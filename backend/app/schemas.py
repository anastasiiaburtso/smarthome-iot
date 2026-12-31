from datetime import datetime, time
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ---------- Авторизація ----------

# Дані форми реєстрації власника. Pydantic автоматично перевіряє формат
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=64)
    first_name: str = Field(min_length=1, max_length=60)
    last_name: str = Field(min_length=1, max_length=60)
    phone: str = Field(pattern=r"^\+?\d{10,15}$")  # +380XXXXXXXXX
    pin: str = Field(pattern=r"^\d{4,6}$")          # 4–6 цифр


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)  # дозволяє створити з об'єкта БД

    user_id: int
    login: str
    first_name: str
    last_name: str
    role: str
    is_active: bool
    access_until: datetime | None = None   # лише для гостя: до коли діє доступ
    access_minutes_left: int | None = None  # лише для гостя: скільки хвилин лишилося
    can_arm: bool = False                   # чи може ставити будинок на охорону / знімати з неї


# ---------- Будинки ----------

class HomeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    address: str = Field(min_length=1, max_length=200)
    tariff_uah_kwh: float = Field(default=4.32, gt=0, le=100)
    rooms: list[str] = Field(default_factory=list)  # кімнати одразу з майстра


class HomeUpdate(BaseModel):  # усі поля необов'язкові — змінюємо лише передані
    name: str | None = Field(default=None, min_length=1, max_length=60)
    address: str | None = Field(default=None, min_length=1, max_length=200)
    tariff_uah_kwh: float | None = Field(default=None, gt=0, le=100)
    security_account_no: str | None = Field(default=None, max_length=30)


class HomeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    home_id: int
    name: str
    address: str
    mode: str
    mode_changed_at: datetime
    security_account_no: str | None
    tariff_uah_kwh: float


class ModeChange(BaseModel):
    mode: Literal["Вдома", "Немає вдома", "Охорона"]
    pin: str | None = None


# ---------- Кімнати ----------

class RoomIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    floor: int = Field(default=1, ge=-2, le=20)  # -2…-1 підвал, 0 цоколь, 1…20 поверхи


class RoomOut(BaseModel):
    room_id: int
    name: str
    floor: int
    device_count: int


# ---------- Пристрої ----------

class DeviceTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    type_id: int
    name: str
    category: str
    nominal_power_w: float
    value_unit: str | None


class DeviceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    room_id: int
    type_id: int
    external_id: str = Field(min_length=3, max_length=64)  # FR-15: ідентифікатор пристрою
    manufacturer: str = Field(default="Невідомо", max_length=60)
    protocol: Literal["Wi-Fi", "Zigbee", "Z-Wave"] = "Wi-Fi"


class DeviceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    room_id: int | None = None
    manufacturer: str | None = Field(default=None, max_length=60)
    protocol: Literal["Wi-Fi", "Zigbee", "Z-Wave"] | None = None


class DeviceOut(BaseModel):
    device_id: int
    home_id: int
    room_id: int
    room_name: str
    room_floor: int
    type_id: int
    type_name: str
    category: str
    value_unit: str | None
    external_id: str
    name: str
    manufacturer: str
    protocol: str
    state: str | None        # з останнього показання
    value: float | None
    power_w: float | None
    is_online: bool
    last_seen: datetime | None
    can_control: bool
    actions: list[str]       # кнопки, які покаже фронтенд


class CommandIn(BaseModel):
    action: Literal["увімкнути", "вимкнути", "встановити значення", "замкнути", "відімкнути"]
    value: float | None = None


class TelemetryPoint(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    recorded_at: datetime
    state: str
    value: float | None
    power_w: float | None
    energy_kwh: float | None


# ---------- Журнал ----------

class EventOut(BaseModel):
    event_id: int
    event_type: str
    occurred_at: datetime
    description: str
    result: str
    notification_status: str | None
    alarm_status: str | None
    device_id: int | None
    device_name: str | None
    user_name: str | None


class SimulateOut(BaseModel):
    incident: bool  # чи стала подія тривогою
    event: EventOut


# ---------- Енергоспоживання ----------

class DayEnergy(BaseModel):
    date: str
    kwh: float
    cost_uah: float


class DeviceEnergy(BaseModel):
    device_id: int
    name: str
    room_name: str
    kwh: float
    cost_uah: float
    share_pct: float


class RoomEnergy(BaseModel):
    room_name: str
    kwh: float
    share_pct: float


class EnergyReport(BaseModel):
    prev_total_kwh: float
    change_pct: float | None
    full_days: int
    forecast_month_kwh: float
    forecast_month_cost_uah: float
    date_from: datetime
    date_to: datetime
    tariff_uah_kwh: float
    total_kwh: float
    cost_uah: float
    avg_daily_kwh: float
    max_day: DayEnergy | None
    min_day: DayEnergy | None
    by_day: list[DayEnergy]
    by_device: list[DeviceEnergy]
    by_room: list[RoomEnergy]


class DeviceStats(BaseModel):
    hours: int
    samples: int
    energy_kwh: float
    min_value: float | None
    max_value: float | None
    avg_value: float | None
    min_power_w: float | None
    max_power_w: float | None
    avg_power_w: float | None


# ---------- Адміністрування ----------

class AdminUserOut(UserOut):
    created_at: datetime
    homes_count: int


class UserActiveIn(BaseModel):
    is_active: bool


class DeviceTypeIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    category: Literal["датчик", "виконавчий"]
    nominal_power_w: float = Field(ge=0, le=10000)
    value_unit: str | None = Field(default=None, max_length=10)


class PlatformStats(BaseModel):
    users_total: int
    users_by_role: dict[str, int]
    homes: int
    devices: int
    events_24h: int
    incidents_24h: int


# ---------- Доступ (члени сім'ї та права на пристрої) ----------

class PermissionItem(BaseModel):
    device_id: int
    can_view: bool
    can_control: bool


class MemberCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=64)
    first_name: str = Field(min_length=1, max_length=60)
    last_name: str = Field(min_length=1, max_length=60)
    relation: str = Field(min_length=1, max_length=30)
    can_change_mode: bool = False


class MemberUpdate(BaseModel):
    relation: str | None = Field(default=None, min_length=1, max_length=30)
    can_change_mode: bool | None = None
    receives_alerts: bool | None = None


class MemberOut(BaseModel):
    member_id: int
    user_id: int
    login: str
    first_name: str
    last_name: str
    relation: str
    can_change_mode: bool
    receives_alerts: bool
    is_active: bool
    joined_at: datetime
    permissions: list[PermissionItem]


class PermissionsIn(BaseModel):
    permissions: list[PermissionItem]


# ---------- Сценарії автоматизації ----------

ActionType = Literal["увімкнути", "вимкнути", "встановити значення", "замкнути", "відімкнути"]


class ScenarioActionIn(BaseModel):
    device_id: int
    action: ActionType
    target_value: float | None = None
    delay_sec: int = Field(default=0, ge=0, le=3600)


class ScenarioIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    trigger_type: Literal["розклад", "подія датчика"]
    schedule_time: time | None = None
    schedule_repeat: Literal["щодня", "будні", "вихідні"] | None = None
    trigger_device_id: int | None = None
    status: Literal["чернетка", "активний", "вимкнений"] = "активний"
    actions: list[ScenarioActionIn] = Field(min_length=1, max_length=20)


class ScenarioStatusIn(BaseModel):
    status: Literal["чернетка", "активний", "вимкнений"]


class ScenarioActionOut(BaseModel):
    step_no: int
    device_id: int
    device_name: str
    action: str
    target_value: float | None
    delay_sec: int


class ScenarioOut(BaseModel):
    scenario_id: int
    home_id: int
    name: str
    status: str
    trigger_type: str
    schedule_time: time | None
    schedule_repeat: str | None
    trigger_device_id: int | None
    trigger_device_name: str | None
    created_at: datetime
    activated_at: datetime | None
    actions: list[ScenarioActionOut]


class ScenarioRunOut(BaseModel):
    executed: int
    scheduled: int
    failed: int
    messages: list[str]


# ---------- Гостьовий доступ ----------

MAX_GUEST_MINUTES = 366 * 24 * 60  # не довше року


class GuestCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=64)
    first_name: str = Field(min_length=1, max_length=60)
    last_name: str = Field(min_length=1, max_length=60)
    purpose: str = Field(min_length=1, max_length=100)
    duration_minutes: int = Field(ge=5, le=MAX_GUEST_MINUTES)
    can_arm: bool = False
    permissions: list[PermissionItem] = []


class GuestUpdate(BaseModel):
    purpose: str | None = Field(default=None, min_length=1, max_length=100)
    can_arm: bool | None = None
    first_name: str | None = Field(default=None, min_length=1, max_length=60)
    last_name: str | None = Field(default=None, min_length=1, max_length=60)


class GuestActivate(BaseModel):
    duration_minutes: int = Field(ge=5, le=MAX_GUEST_MINUTES)


class GuestOut(BaseModel):
    guest_id: int
    user_id: int
    login: str
    first_name: str
    last_name: str
    purpose: str
    access_code: str
    valid_from: datetime
    valid_to: datetime
    status: str            # як збережено в БД: активний / скасований / завершений
    state: str             # фактичний стан: діє / очікує / закінчився / деактивовано
    minutes_left: int      # скільки хвилин лишилося (0, якщо не діє)
    is_active: bool
    can_arm: bool          # дозвіл ставити/знімати охорону
    permissions: list[PermissionItem]
