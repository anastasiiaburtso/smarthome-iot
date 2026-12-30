from datetime import datetime

from sqlalchemy import select

from ..models import Device, DeviceTelemetry, DeviceType

STATE_ON, STATE_OFF = "увімкнено", "вимкнено"
STATE_LOCKED, STATE_UNLOCKED = "замкнено", "відімкнено"
STATE_NORMAL, STATE_TRIGGERED = "норма", "спрацював"

# Найбільший інтервал між показаннями, який вважаємо безперервною роботою.
# Якщо сервер був вимкнений довше, пристрій вважається офлайн і цей час не рахується в енергію.
MAX_GAP_HOURS = 1.0

# Допустимі межі значень за одиницею виміру типу пристрою
VALUE_LIMITS = {"%": (0, 100), "°C": (5, 30)}


def is_lock(t: DeviceType) -> bool:
    return t.name == "замок"


def allowed_actions(t: DeviceType) -> list[str]:
    """Які команди підтримує тип пристрою (датчиками керувати не можна)."""
    if t.category == "датчик":
        return []
    if is_lock(t):
        return ["замкнути", "відімкнути"]
    actions = ["увімкнути", "вимкнути"]
    if t.value_unit in VALUE_LIMITS:
        actions.append("встановити значення")
    return actions


def initial_state(t: DeviceType) -> tuple[str, float | None]:
    """Стан щойно доданого пристрою."""
    if t.category == "датчик":
        return STATE_NORMAL, (45.0 if t.value_unit == "%" else None)  # датчик клімату показує вологість
    if is_lock(t):
        return STATE_LOCKED, None
    return STATE_OFF, {"%": 100.0, "°C": 21.0}.get(t.value_unit)


def calc_power(t: DeviceType, state: str, value: float | None) -> float:
    """Миттєва потужність, Вт. Датчики й замок споживають постійно (режим очікування)."""
    if t.category == "датчик" or is_lock(t):
        return t.nominal_power_w
    if state != STATE_ON:
        return 0.0
    if t.value_unit == "%" and value is not None:  # яскравість 50 % → половина потужності
        return round(t.nominal_power_w * value / 100, 2)
    return t.nominal_power_w


def latest_telemetry(db, device_id: int) -> DeviceTelemetry | None:
    return db.scalar(
        select(DeviceTelemetry)
        .where(DeviceTelemetry.device_id == device_id)
        .order_by(DeviceTelemetry.recorded_at.desc())
        .limit(1)
    )


def write_telemetry(db, device: Device, state: str, value: float | None,
                    when: datetime | None = None, power_w: float | None = None) -> DeviceTelemetry:
    """Записує нове показання. Енергія за інтервал: E = P_попер · Δt (кВт·год)."""
    when = when or datetime.now()
    prev = latest_telemetry(db, device.device_id)
    energy = 0.0
    if prev is not None:
        dt_hours = max((when - prev.recorded_at).total_seconds(), 0) / 3600
        dt_hours = min(dt_hours, MAX_GAP_HOURS)  # розрив у даних не рахуємо як споживання
        energy = (prev.power_w or 0) * dt_hours / 1000
    if power_w is None:
        power_w = calc_power(device.type, state, value)
    row = DeviceTelemetry(device_id=device.device_id, recorded_at=when, state=state, value=value,
                          power_w=power_w, energy_kwh=round(energy, 5), is_online=True)
    db.add(row)
    return row


def apply_action(db, device: Device, action: str, value: float | None) -> DeviceTelemetry:
    """Виконує команду: перевіряє її і записує новий стан. Помилка → ValueError."""
    t = device.type
    if action not in allowed_actions(t):
        raise ValueError(f"Дія «{action}» недоступна для типу «{t.name}»")

    current = latest_telemetry(db, device.device_id)
    state, val = (current.state, current.value) if current else initial_state(t)

    if action == "увімкнути":
        state = STATE_ON
    elif action == "вимкнути":
        state = STATE_OFF
    elif action == "замкнути":
        state = STATE_LOCKED
    elif action == "відімкнути":
        state = STATE_UNLOCKED
    elif action == "встановити значення":
        low, high = VALUE_LIMITS[t.value_unit]
        if value is None or not low <= value <= high:
            raise ValueError(f"Значення має бути від {low} до {high} {t.value_unit}")
        val, state = value, STATE_ON  # зміна значення вмикає пристрій

    return write_telemetry(db, device, state, val)
