from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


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


class RoomOut(BaseModel):
    room_id: int
    name: str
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