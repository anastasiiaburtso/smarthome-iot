import asyncio
import random
from datetime import datetime, timedelta

from sqlalchemy import select

from ..database import SessionLocal
from ..models import Device
from .devices import STATE_NORMAL, STATE_ON, STATE_TRIGGERED, latest_telemetry, write_telemetry
from .events import log_event
from .scenarios import run_sensor_scenarios, scheduler_tick

TICK_SECONDS = 60                     # як часто працює симулятор
HEARTBEAT = timedelta(minutes=15)     # неактивні пристрої «звітують» раз на 15 хв

CRITICAL_SENSORS = {"датчик диму", "датчик чадного газу", "датчик витоку води"}  # FR-06, FR-07
SECURITY_SENSORS = {"датчик руху", "датчик відкриття"}                           # FR-08
CLIMATE_SENSOR = "датчик клімату"     # вологість повітря, %
CLIMATE_EVERY = timedelta(minutes=5)
HUMIDITY_HIGH = 78.0                  # «спрацювання» — висока вологість


def simulate_tick():
    """Один крок симуляції: нові показання для пристроїв (викликається щохвилини)."""
    db = SessionLocal()
    try:
        now = datetime.now()
        for device in db.scalars(select(Device)).all():
            last = latest_telemetry(db, device.device_id)
            if last is None:
                continue
            if device.type.name == CLIMATE_SENSOR:
                # вологість змінюється плавно: випадкове блукання в межах 35–65 %
                if now - last.recorded_at >= CLIMATE_EVERY:
                    base = last.value if last.value is not None and last.value < 70 else 50.0
                    humidity = round(min(65.0, max(35.0, base + random.uniform(-1.5, 1.5))), 1)
                    write_telemetry(db, device, STATE_NORMAL, humidity, when=now)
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


SCHEDULER_SECONDS = 5  # як часто перевіряються розклад сценаріїв і відкладені дії


async def run_simulator(stop: asyncio.Event):
    """Нескінченний цикл, який стартує разом із сервером і зупиняється з ним.
    Кожні 5 с — планувальник сценаріїв, кожні 60 с — генерація телеметрії."""
    elapsed = TICK_SECONDS  # перший крок симуляції — одразу після старту
    while not stop.is_set():
        try:
            await asyncio.to_thread(scheduler_tick)
            if elapsed >= TICK_SECONDS:
                await asyncio.to_thread(simulate_tick)  # БД — в окремому потоці, щоб не блокувати сервер
                elapsed = 0
        except Exception as error:
            print("Симулятор: помилка —", error)
        try:
            await asyncio.wait_for(stop.wait(), timeout=SCHEDULER_SECONDS)
        except asyncio.TimeoutError:
            elapsed += SCHEDULER_SECONDS


def t_is_climate(device: Device) -> bool:
    return device.type.name == CLIMATE_SENSOR


def acknowledge_alarm(db, device: Device, user_id: int):
    """Користувач підтвердив тривогу: датчик повертається в стан «норма»."""
    if device.type.category != "датчик":
        raise ValueError("Підтвердити можна лише тривогу датчика")
    last = latest_telemetry(db, device.device_id)
    keep = last.value if last is not None and t_is_climate(device) else None
    write_telemetry(db, device, STATE_NORMAL, keep)
    log_event(db, device.home_id, "інцидент", f"Тривогу «{device.name}» ({device.room.name}) підтверджено",
              device_id=device.device_id, user_id=user_id)


def trigger_sensor(db, device: Device):
    """Імітація спрацювання датчика + реакція з урахуванням режиму будинку (процес 6.0 DFD)."""
    t, home = device.type, device.home
    if t.category != "датчик":
        raise ValueError("Подію можна імітувати лише для датчика")

    if t.name == CLIMATE_SENSOR:
        # Імітація: різко зросла вологість (душ, готування) — без тривоги, з порадою; потім повертається до норми
        write_telemetry(db, device, STATE_TRIGGERED, HUMIDITY_HIGH)
        write_telemetry(db, device, STATE_NORMAL, 62.0, when=datetime.now() + timedelta(seconds=1))
        event = log_event(db, home.home_id, "інцидент",
                          f"Висока вологість {HUMIDITY_HIGH:g} % («{device.name}», {device.room.name}) — рекомендовано провітрити",
                          device_id=device.device_id)
        db.flush()
        run_sensor_scenarios(db, device)
        return False, event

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

    if not incident:
        # Не тривога (напр. двері відчинили, коли всі вдома): датчик одразу повертається в норму
        write_telemetry(db, device, STATE_NORMAL, None, when=datetime.now() + timedelta(seconds=1))

    # У режимі «Охорона» сигнал «передається» охоронній компанії (FR-14, імітація)
    alarm = "прийнято" if incident and home.mode == "Охорона" else None
    event = log_event(db, home.home_id, "інцидент", text, device_id=device.device_id,
                      notification_status="доставлено" if incident else None, alarm_status=alarm)
    db.flush()
    run_sensor_scenarios(db, device)  # сценарії з тригером «подія датчика»
    return incident, event
