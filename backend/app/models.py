from datetime import datetime, time

from sqlalchemy import (
    Boolean, DateTime, Enum, Float, ForeignKey, Integer,
    SmallInteger, String, Time, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


# Допоміжна функція: ENUM як у MySQL. У SQLite зберігається як текст + CHECK-обмеження
def enum(*values, name):
    return Enum(*values, name=name, native_enum=False, create_constraint=True, length=30)


# ---------- Користувачі та ролі ----------

class User(Base):
    __tablename__ = "user"

    user_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    login: Mapped[str] = mapped_column(String(100), unique=True)  # email
    password_hash: Mapped[str] = mapped_column(String(255))
    last_name: Mapped[str] = mapped_column(String(60))
    first_name: Mapped[str] = mapped_column(String(60))
    role: Mapped[str] = mapped_column(
        enum("власник", "член сім’ї", "гість", "адміністратор", name="user_role"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)  # розширення: блокування адміном
    push_token: Mapped[str | None] = mapped_column(String(255))     # з ЛР-4, у вебверсії не використовується
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    owner: Mapped["Owner | None"] = relationship(back_populates="user")


class Owner(Base):
    __tablename__ = "owner"

    owner_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("user.user_id"), unique=True)
    phone: Mapped[str] = mapped_column(String(20))
    backup_email: Mapped[str | None] = mapped_column(String(100))
    two_factor_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    pin_code_hash: Mapped[str] = mapped_column(String(255))  # PIN для режиму «Охорона»

    user: Mapped["User"] = relationship(back_populates="owner")
    homes: Mapped[list["Home"]] = relationship(back_populates="owner")


class FamilyMember(Base):
    __tablename__ = "family_member"

    member_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("user.user_id"), unique=True)
    home_id: Mapped[int] = mapped_column(ForeignKey("home.home_id"))
    relation: Mapped[str] = mapped_column(String(30))  # «донька», «чоловік»...
    can_change_mode: Mapped[bool] = mapped_column(Boolean, default=False)
    receives_alerts: Mapped[bool] = mapped_column(Boolean, default=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    user: Mapped["User"] = relationship()


class Guest(Base):
    __tablename__ = "guest"

    guest_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("user.user_id"), unique=True)
    home_id: Mapped[int] = mapped_column(ForeignKey("home.home_id"))
    access_code: Mapped[str] = mapped_column(String(64), unique=True)
    purpose: Mapped[str] = mapped_column(String(100))
    valid_from: Mapped[datetime] = mapped_column(DateTime)
    valid_to: Mapped[datetime] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(
        enum("активний", "скасований", "завершений", name="guest_status"), default="активний")
    can_arm: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")  # ставити/знімати охорону

    user: Mapped["User"] = relationship()


# ---------- Будинок і кімнати ----------

class Home(Base):
    __tablename__ = "home"

    home_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("owner.owner_id"))
    name: Mapped[str] = mapped_column(String(60))
    address: Mapped[str] = mapped_column(String(200))
    mode: Mapped[str] = mapped_column(
        enum("Вдома", "Немає вдома", "Охорона", name="home_mode"), default="Вдома")
    mode_changed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    security_account_no: Mapped[str | None] = mapped_column(String(30))
    tariff_uah_kwh: Mapped[float] = mapped_column(Float, default=4.32)  # розширення: тариф, грн/кВт·год

    owner: Mapped["Owner"] = relationship(back_populates="homes")
    rooms: Mapped[list["Room"]] = relationship(back_populates="home")
    devices: Mapped[list["Device"]] = relationship(back_populates="home")


class Room(Base):  # розширення: окрема сутність замість device.room VARCHAR
    __tablename__ = "room"
    __table_args__ = (UniqueConstraint("home_id", "name"),)  # у будинку немає двох однакових кімнат

    room_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    home_id: Mapped[int] = mapped_column(ForeignKey("home.home_id"))
    name: Mapped[str] = mapped_column(String(40))
    floor: Mapped[int] = mapped_column(SmallInteger, default=1, server_default="1")  # 0 — цоколь, -1 — підвал

    home: Mapped["Home"] = relationship(back_populates="rooms")
    devices: Mapped[list["Device"]] = relationship(back_populates="room")


# ---------- Пристрої ----------

class DeviceType(Base):  # розширення: каталог типів (замість ENUM), керує адмін
    __tablename__ = "device_type"

    type_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(40), unique=True)  # «освітлення», «датчик диму»...
    category: Mapped[str] = mapped_column(enum("датчик", "виконавчий", name="type_category"))
    nominal_power_w: Mapped[float] = mapped_column(Float, default=0)  # для симулятора і енергії
    value_unit: Mapped[str | None] = mapped_column(String(10))       # «°C», «%»...


class Device(Base):
    __tablename__ = "device"

    device_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    home_id: Mapped[int] = mapped_column(ForeignKey("home.home_id"))
    room_id: Mapped[int] = mapped_column(ForeignKey("room.room_id"))
    type_id: Mapped[int] = mapped_column(ForeignKey("device_type.type_id"))
    external_id: Mapped[str] = mapped_column(String(64), unique=True)  # FR-15: ідентифікатор пристрою
    name: Mapped[str] = mapped_column(String(60))
    manufacturer: Mapped[str] = mapped_column(String(60))
    protocol: Mapped[str] = mapped_column(enum("Wi-Fi", "Zigbee", "Z-Wave", name="device_protocol"))
    added_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    home: Mapped["Home"] = relationship(back_populates="devices")
    room: Mapped["Room"] = relationship(back_populates="devices")
    type: Mapped["DeviceType"] = relationship()


class DevicePermission(Base):  # M:N «Користувач – Пристрій»
    __tablename__ = "device_permission"

    user_id: Mapped[int] = mapped_column(ForeignKey("user.user_id"), primary_key=True)
    device_id: Mapped[int] = mapped_column(ForeignKey("device.device_id"), primary_key=True)
    can_view: Mapped[bool] = mapped_column(Boolean, default=True)
    can_control: Mapped[bool] = mapped_column(Boolean, default=False)
    granted_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now, onupdate=datetime.now)


class DeviceTelemetry(Base):  # показання; PK = (device_id, recorded_at)
    __tablename__ = "device_telemetry"

    device_id: Mapped[int] = mapped_column(ForeignKey("device.device_id"), primary_key=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime, primary_key=True)
    state: Mapped[str] = mapped_column(String(30))         # «увімкнено», «замкнено», «спрацював»...
    value: Mapped[float | None] = mapped_column(Float)     # температура, яскравість...
    power_w: Mapped[float | None] = mapped_column(Float)   # миттєва потужність, Вт
    energy_kwh: Mapped[float | None] = mapped_column(Float)  # енергія за інтервал від попереднього показання
    is_online: Mapped[bool] = mapped_column(Boolean, default=True)


# ---------- Сценарії ----------

class Scenario(Base):
    __tablename__ = "scenario"

    scenario_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    home_id: Mapped[int] = mapped_column(ForeignKey("home.home_id"))
    name: Mapped[str] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(
        enum("чернетка", "активний", "вимкнений", name="scenario_status"), default="чернетка")
    trigger_type: Mapped[str] = mapped_column(enum("розклад", "подія датчика", name="trigger_type"))
    schedule_time: Mapped[time | None] = mapped_column(Time)
    schedule_repeat: Mapped[str | None] = mapped_column(
        enum("щодня", "будні", "вихідні", name="schedule_repeat"))
    trigger_device_id: Mapped[int | None] = mapped_column(ForeignKey("device.device_id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    activated_at: Mapped[datetime | None] = mapped_column(DateTime)

    actions: Mapped[list["ScenarioAction"]] = relationship(
        order_by="ScenarioAction.step_no", cascade="all, delete-orphan")


class ScenarioAction(Base):  # M:N «Сценарій – Пристрій»
    __tablename__ = "scenario_action"

    scenario_id: Mapped[int] = mapped_column(ForeignKey("scenario.scenario_id"), primary_key=True)
    device_id: Mapped[int] = mapped_column(ForeignKey("device.device_id"), primary_key=True)
    step_no: Mapped[int] = mapped_column(SmallInteger)
    action: Mapped[str] = mapped_column(enum(
        "увімкнути", "вимкнути", "встановити значення", "замкнути", "відімкнути", name="action_type"))
    target_value: Mapped[str | None] = mapped_column(String(20))
    delay_sec: Mapped[int] = mapped_column(SmallInteger, default=0)


# ---------- Журнал ----------

class EventLog(Base):
    __tablename__ = "event_log"

    event_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    home_id: Mapped[int] = mapped_column(ForeignKey("home.home_id"))
    device_id: Mapped[int | None] = mapped_column(ForeignKey("device.device_id"))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("user.user_id"))
    event_type: Mapped[str] = mapped_column(enum(
        "виконання сценарію", "команда", "інцидент", "зміна доступу", name="event_type"))
    occurred_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    description: Mapped[str] = mapped_column(String(255))
    result: Mapped[str] = mapped_column(enum("успіх", "помилка", name="event_result"))
    notification_status: Mapped[str | None] = mapped_column(
        enum("доставлено", "не доставлено", name="notification_status"))
    alarm_status: Mapped[str | None] = mapped_column(
        enum("прийнято", "не прийнято", name="alarm_status"))

    # Зручний доступ до пов'язаних об'єктів (стовпців не додає)
    device: Mapped["Device | None"] = relationship()
    user: Mapped["User | None"] = relationship()
