"""Виконання сценаріїв автоматизації (FR-04, FR-05)."""
import threading
from datetime import datetime, timedelta

from sqlalchemy import select

from ..database import SessionLocal
from ..models import Device, DevicePermission, Scenario
from .devices import apply_action
from .events import log_event

# Відкладені дії (з затримкою delay_sec): виконуються планувальником
_pending: list[dict] = []
_lock = threading.Lock()
# Щоб сценарій за розкладом не запустився двічі за одну хвилину
_last_scheduled_run: dict[int, str] = {}

WEEKDAYS = {"щодня": range(7), "будні": range(5), "вихідні": (5, 6)}


def _value(action) -> float | None:
    return float(action.target_value) if action.target_value not in (None, "") else None


def run_scenario(db, scenario: Scenario, reason: str, user=None) -> dict:
    """Запускає сценарій: дії без затримки — одразу, із затримкою — у чергу.
    Член сім'ї виконує лише дії над пристроями, якими має право керувати."""
    allowed = None
    if user is not None and user.role != "власник":
        allowed = {p.device_id for p in db.scalars(
            select(DevicePermission).where(DevicePermission.user_id == user.user_id, DevicePermission.can_control))}

    executed = scheduled = failed = 0
    messages = []
    now = datetime.now()
    for a in scenario.actions:
        device = db.get(Device, a.device_id)
        if device is None:
            continue
        if allowed is not None and a.device_id not in allowed:
            failed += 1
            messages.append(f"«{device.name}»: немає права керувати")
            continue
        if a.delay_sec > 0:
            with _lock:
                _pending.append({"due": now + timedelta(seconds=a.delay_sec), "scenario": scenario.name,
                                 "home_id": scenario.home_id, "device_id": a.device_id,
                                 "action": a.action, "value": _value(a)})
            scheduled += 1
            messages.append(f"«{device.name}»: {a.action} через {a.delay_sec} с")
            continue
        try:
            apply_action(db, device, a.action, _value(a))
            executed += 1
            messages.append(f"«{device.name}»: {a.action}")
        except ValueError as error:
            failed += 1
            messages.append(f"«{device.name}»: {error}")

    log_event(db, scenario.home_id, "виконання сценарію",
              f"Сценарій «{scenario.name}» ({reason}): виконано {executed}, відкладено {scheduled}, помилок {failed}",
              result="успіх" if failed == 0 else "помилка", user_id=user.user_id if user else None)
    return {"executed": executed, "scheduled": scheduled, "failed": failed, "messages": messages}


def run_sensor_scenarios(db, device: Device):
    """Активні сценарії, що запускаються спрацюванням цього датчика."""
    for s in db.scalars(select(Scenario).where(
            Scenario.trigger_device_id == device.device_id, Scenario.status == "активний")).all():
        run_scenario(db, s, f"спрацював «{device.name}»")


def scheduler_tick():
    """Викликається кожні кілька секунд: відкладені дії та сценарії за розкладом."""
    now = datetime.now()
    with _lock:
        due = [p for p in _pending if p["due"] <= now]
        _pending[:] = [p for p in _pending if p["due"] > now]

    db = SessionLocal()
    try:
        for p in due:
            device = db.get(Device, p["device_id"])
            if device is None:
                continue
            try:
                apply_action(db, device, p["action"], p["value"])
                log_event(db, p["home_id"], "виконання сценарію",
                          f"Сценарій «{p['scenario']}»: відкладена дія «{device.name}» — {p['action']}",
                          device_id=device.device_id)
            except ValueError as error:
                log_event(db, p["home_id"], "виконання сценарію",
                          f"Сценарій «{p['scenario']}»: «{device.name}» — {error}", result="помилка",
                          device_id=device.device_id)
            db.commit()

        minute_key = now.strftime("%Y-%m-%d %H:%M")
        for s in db.scalars(select(Scenario).where(
                Scenario.trigger_type == "розклад", Scenario.status == "активний")).all():
            if s.schedule_time is None or s.schedule_repeat is None:
                continue
            if (s.schedule_time.hour, s.schedule_time.minute) != (now.hour, now.minute):
                continue
            if now.weekday() not in WEEKDAYS[s.schedule_repeat] or _last_scheduled_run.get(s.scenario_id) == minute_key:
                continue
            _last_scheduled_run[s.scenario_id] = minute_key
            run_scenario(db, s, f"за розкладом {s.schedule_time.strftime('%H:%M')}")
            db.commit()
    finally:
        db.close()
