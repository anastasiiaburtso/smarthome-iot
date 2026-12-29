from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..constants import ROLE_OWNER
from ..database import get_db
from ..deps import get_accessible_home, get_current_user, get_device_for_user, get_owned_home
from ..models import (Device, DevicePermission, DeviceTelemetry, DeviceType, EventLog, Room,
                      Scenario, ScenarioAction, User)
from ..schemas import (CommandIn, DeviceCreate, DeviceOut, DeviceTypeOut, DeviceUpdate, SimulateOut,
                       TelemetryPoint)
from ..services.devices import allowed_actions, apply_action, initial_state, latest_telemetry, write_telemetry
from ..services.events import event_out, log_event
from ..services.simulator import acknowledge_alarm, trigger_sensor

router = APIRouter(tags=["Пристрої"])


def device_out(db: Session, d: Device, can_control: bool) -> DeviceOut:
    """Збирає відповідь: дані пристрою + поточний стан з останньої телеметрії."""
    t = latest_telemetry(db, d.device_id)
    return DeviceOut(
        device_id=d.device_id, home_id=d.home_id, room_id=d.room_id, room_name=d.room.name, room_floor=d.room.floor,
        type_id=d.type_id, type_name=d.type.name, category=d.type.category,
        value_unit=d.type.value_unit, external_id=d.external_id, name=d.name,
        manufacturer=d.manufacturer, protocol=d.protocol,
        state=t.state if t else None, value=t.value if t else None,
        power_w=t.power_w if t else None, is_online=t.is_online if t else False,
        last_seen=t.recorded_at if t else None,
        can_control=can_control, actions=allowed_actions(d.type) if can_control else [],
    )


def owner_only(user: User):
    if user.role != ROLE_OWNER:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Дія доступна лише власнику будинку")


@router.get("/api/device-types", response_model=list[DeviceTypeOut])
def list_device_types(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(DeviceType).order_by(DeviceType.name)).all()


@router.get("/api/homes/{home_id}/devices", response_model=list[DeviceOut])
def list_devices(home_id: int, room_id: int | None = None,
                 user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    home = get_accessible_home(db, home_id, user)
    devices = sorted(home.devices, key=lambda d: (d.room.name, d.name))
    if room_id is not None:  # фільтр за кімнатою (?room_id=2)
        devices = [d for d in devices if d.room_id == room_id]

    if user.role == ROLE_OWNER:
        return [device_out(db, d, True) for d in devices]

    # Член сім'ї / гість: лише пристрої з дозволом can_view
    perms = {p.device_id: p for p in db.scalars(
        select(DevicePermission).where(DevicePermission.user_id == user.user_id))}
    return [device_out(db, d, perms[d.device_id].can_control)
            for d in devices if d.device_id in perms and perms[d.device_id].can_view]


@router.post("/api/homes/{home_id}/devices", response_model=DeviceOut, status_code=status.HTTP_201_CREATED)
def create_device(home_id: int, data: DeviceCreate,
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    room = db.get(Room, data.room_id)
    if room is None or room.home_id != home_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Кімнату не знайдено")
    dtype = db.get(DeviceType, data.type_id)
    if dtype is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Тип пристрою не знайдено")
    if db.scalar(select(Device.device_id).where(Device.external_id == data.external_id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Пристрій з таким ідентифікатором уже зареєстровано")

    device = Device(home_id=home_id, room=room, type=dtype, external_id=data.external_id,
                    name=data.name, manufacturer=data.manufacturer, protocol=data.protocol)
    db.add(device)
    db.flush()  # отримуємо device_id до commit
    state, value = initial_state(dtype)
    write_telemetry(db, device, state, value)
    log_event(db, home_id, "команда", f"Додано пристрій «{device.name}» ({dtype.name})",
              device_id=device.device_id, user_id=user.user_id)
    db.commit()
    return device_out(db, device, True)


@router.put("/api/devices/{device_id}", response_model=DeviceOut)
def update_device(device_id: int, data: DeviceUpdate,
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    device, _ = get_device_for_user(db, device_id, user)
    owner_only(user)
    changes = data.model_dump(exclude_unset=True)
    if "room_id" in changes:
        room = db.get(Room, changes.pop("room_id"))
        if room is None or room.home_id != device.home_id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Кімнату не знайдено")
        device.room = room
    for field, value in changes.items():
        setattr(device, field, value)
    db.commit()
    return device_out(db, device, True)


@router.delete("/api/devices/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_device(device_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    device, _ = get_device_for_user(db, device_id, user)
    owner_only(user)
    # Прибираємо залежні записи; журнал зберігаємо, але відв'язуємо від пристрою
    db.execute(delete(DeviceTelemetry).where(DeviceTelemetry.device_id == device_id))
    db.execute(delete(DevicePermission).where(DevicePermission.device_id == device_id))
    db.execute(delete(ScenarioAction).where(ScenarioAction.device_id == device_id))
    db.execute(update(Scenario).where(Scenario.trigger_device_id == device_id).values(trigger_device_id=None))
    db.execute(update(EventLog).where(EventLog.device_id == device_id).values(device_id=None))
    log_event(db, device.home_id, "команда", f"Видалено пристрій «{device.name}»", user_id=user.user_id)
    db.delete(device)
    db.commit()


@router.post("/api/devices/{device_id}/command", response_model=DeviceOut)
def send_command(device_id: int, data: CommandIn,
                 user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    device, can_control = get_device_for_user(db, device_id, user, need_control=True)
    description = f"«{device.name}»: {data.action}"
    if data.action == "встановити значення" and data.value is not None:
        description += f" {data.value:g} {device.type.value_unit or ''}".rstrip()
    try:
        apply_action(db, device, data.action, data.value)
    except ValueError as error:
        # Невдала команда теж потрапляє в журнал (результат «помилка»)
        db.rollback()
        log_event(db, device.home_id, "команда", description, result="помилка",
                  device_id=device_id, user_id=user.user_id)
        db.commit()
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error))
    log_event(db, device.home_id, "команда", description, device_id=device_id, user_id=user.user_id)
    db.commit()
    return device_out(db, device, can_control)


@router.get("/api/devices/{device_id}/telemetry", response_model=list[TelemetryPoint])
def get_telemetry(device_id: int, hours: int = Query(24, ge=1, le=24 * 31),
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_device_for_user(db, device_id, user)
    since = datetime.now() - timedelta(hours=hours)
    return db.scalars(
        select(DeviceTelemetry)
        .where(DeviceTelemetry.device_id == device_id, DeviceTelemetry.recorded_at >= since)
        .order_by(DeviceTelemetry.recorded_at)
    ).all()


@router.post("/api/devices/{device_id}/simulate", response_model=SimulateOut)
def simulate_event(device_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Кнопка «Симулювати подію» для датчиків (лише власник)."""
    device, _ = get_device_for_user(db, device_id, user)
    owner_only(user)
    try:
        incident, event = trigger_sensor(db, device)
    except ValueError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error))
    db.commit()
    return SimulateOut(incident=incident, event=event_out(event))


@router.post("/api/devices/{device_id}/acknowledge", response_model=DeviceOut)
def acknowledge(device_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Підтвердження тривоги: датчик повертається в «норма» (власник або член сім'ї з доступом)."""
    device, can_control = get_device_for_user(db, device_id, user)
    try:
        acknowledge_alarm(db, device, user.user_id)
    except ValueError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error))
    db.commit()
    return device_out(db, device, can_control)
