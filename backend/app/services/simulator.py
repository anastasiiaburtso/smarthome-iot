import asyncio
import random
from datetime import datetime, timedelta

from sqlalchemy import select

from ..database import SessionLocal
from ..models import Device
from .devices import STATE_NORMAL, STATE_ON, STATE_TRIGGERED, latest_telemetry, write_telemetry
from .events import log_event

TICK_SECONDS = 60                     # як часто працює симулятор
HEARTBEAT = timedelta(minutes=15)     # неактивні пристрої «звітують» раз на 15 хв
TRIGGER_RESET = timedelta(minutes=2)  # датчик повертається в «норма» через 2 хв

CRITICAL_SENSORS = {"датчик диму", "датчик чадного газу", "датчик витоку води"}  # FR-06, FR-07
SECURITY_SENSORS = {"датчик руху", "датчик відкриття"}                           # FR-08


def simulate_tick():
    """Один крок симуляції: нові показання для пристроїв (викликається щохвилини)."""
    db = SessionLocal()
    try:
        now = datetime.now()
        for device in db.scalars(select(Device)).all():
            last = latest_telemetry(db, device.device_id)
            if last is None:
                continue
            if last.state == STATE_TRIGGERED and now - last.recorded_at >= TRIGGER_RESET:
                write_telemetry(db, device, STATE_NORMAL, last.value, when=now)
                continue
            active = last.state == STATE_ON
            if not active and now - last.recorded_at < HEARTBEAT:
                continue
            power = None
            if active and device.type.name == "термостат":
                # нагрівач працює циклами: 30–70 % номінальної потужності
                power = round(device.type.nominal_power_w * random.uniform(0.3, 0.7), 1)
            write_telemetry(db, device, last.state, last.value, when=now, power_w=power)
        db.commit()
    finally:
        db.close()


async def run_simulator(stop: asyncio.Event):
    """Нескінченний цикл, який стартує разом із сервером і зупиняється з ним."""
    while not stop.is_set():
        try:
            await asyncio.to_thread(simulate_tick)  # БД — в окремому потоці, щоб не блокувати сервер
        except Exception as error:
            print("Симулятор: помилка —", error)
        try:
            await asyncio.wait_for(stop.wait(), timeout=TICK_SECONDS)
        except asyncio.TimeoutError:
            pass


def trigger_sensor(db, device: Device):
    """Імітація спрацювання датчика + реакція з урахуванням режиму будинку (процес 6.0 DFD)."""
    t, home = device.type, device.home
    if t.category != "датчик":
        raise ValueError("Подію можна імітувати лише для датчика")

    write_telemetry(db, device, STATE_TRIGGERED, None)

    if t.name in CRITICAL_SENSORS:
        incident = True
        text = f"КРИТИЧНО: спрацював «{device.name}» ({device.room.name})"
    elif t.name in SECURITY_SENSORS and home.mode in ("Немає вдома", "Охорона"):
        incident = True
        text = f"Тривога: спрацював «{device.name}» ({device.room.name}) у режимі «{home.mode}»"
    else:
        incident = False
        text = f"Спрацював «{device.name}» ({device.room.name}), режим «{home.mode}» — без тривоги"

    # У режимі «Охорона» сигнал «передається» охоронній компанії (FR-14, імітація)
    alarm = "прийнято" if incident and home.mode == "Охорона" else None
    event = log_event(db, home.home_id, "інцидент", text, device_id=device.device_id,
                      notification_status="доставлено" if incident else None, alarm_status=alarm)
    return incident, event
