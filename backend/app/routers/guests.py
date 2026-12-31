import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..constants import ROLE_GUEST
from ..database import get_db
from ..deps import get_current_user, get_owned_home
from ..models import Device, DevicePermission, EventLog, Guest, Home, User
from ..schemas import GuestActivate, GuestCreate, GuestOut, GuestUpdate, PermissionItem, PermissionsIn
from ..security import hash_password
from ..services.events import log_event
from ..services.guests import duration_text, guest_state, minutes_left

# Гостьовий доступ (FR-09, FR-10): обмежений за часом і за пристроями; лише власник.
# Гостя не обов'язково видаляти: його можна деактивувати, а потім знову активувати на новий термін.
router = APIRouter(prefix="/api/homes/{home_id}/guests", tags=["Гості"])


def guest_out(db: Session, g: Guest) -> GuestOut:
    perms = db.scalars(
        select(DevicePermission).join(Device, Device.device_id == DevicePermission.device_id)
        .where(DevicePermission.user_id == g.user_id, Device.home_id == g.home_id)
    ).all()
    u = g.user
    return GuestOut(
        guest_id=g.guest_id, user_id=u.user_id, login=u.login, first_name=u.first_name, last_name=u.last_name,
        purpose=g.purpose, access_code=g.access_code, valid_from=g.valid_from, valid_to=g.valid_to,
        status=g.status, state=guest_state(g), minutes_left=minutes_left(g), is_active=u.is_active, can_arm=g.can_arm,
        permissions=[PermissionItem(device_id=p.device_id, can_view=p.can_view, can_control=p.can_control) for p in perms],
    )


def get_guest(db: Session, home_id: int, guest_id: int) -> Guest:
    g = db.get(Guest, guest_id)
    if g is None or g.home_id != home_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Гостя не знайдено")
    return g


def save_permissions(db: Session, home: Home, user_id: int, items: list[PermissionItem]) -> int:
    home_devices = {d.device_id for d in home.devices}
    unknown = [p.device_id for p in items if p.device_id not in home_devices]
    if unknown:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Пристрої не належать будинку: {unknown}")
    db.execute(delete(DevicePermission).where(
        DevicePermission.user_id == user_id, DevicePermission.device_id.in_(home_devices)))
    granted = 0
    for p in items:
        if p.can_view or p.can_control:
            db.add(DevicePermission(user_id=user_id, device_id=p.device_id, can_view=True, can_control=p.can_control))
            granted += 1
    return granted


@router.get("", response_model=list[GuestOut])
def list_guests(home_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    guests = db.scalars(select(Guest).where(Guest.home_id == home_id).order_by(Guest.valid_from.desc())).all()
    return [guest_out(db, g) for g in guests]


@router.post("", response_model=GuestOut, status_code=status.HTTP_201_CREATED)
def add_guest(home_id: int, data: GuestCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    home = get_owned_home(db, home_id, user)
    email = data.email.lower()
    if db.scalar(select(User).where(User.login == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Користувач з таким email уже існує")
    guest_user = User(login=email, password_hash=hash_password(data.password),
                      first_name=data.first_name, last_name=data.last_name, role=ROLE_GUEST)
    db.add(guest_user)
    db.flush()
    now = datetime.now()
    g = Guest(user_id=guest_user.user_id, home_id=home_id, access_code=secrets.token_hex(4).upper(),
              purpose=data.purpose, valid_from=now, valid_to=now + timedelta(minutes=data.duration_minutes), status="активний",
              can_arm=data.can_arm)
    db.add(g)
    granted = save_permissions(db, home, guest_user.user_id, data.permissions)
    log_event(db, home_id, "зміна доступу",
              f"Надано гостьовий доступ: {data.first_name} {data.last_name} ({data.purpose}) на {duration_text(data.duration_minutes)}, пристроїв — {granted}",
              user_id=user.user_id)
    db.commit()
    return guest_out(db, g)


@router.put("/{guest_id}", response_model=GuestOut)
def update_guest(home_id: int, guest_id: int, data: GuestUpdate,
                 user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    g = get_guest(db, home_id, guest_id)
    values = data.model_dump(exclude_unset=True)
    if "purpose" in values:
        g.purpose = values["purpose"]
    if values.get("can_arm") is not None and values["can_arm"] != g.can_arm:
        g.can_arm = values["can_arm"]
        log_event(db, home_id, "зміна доступу",
                  f"Гостю {g.user.first_name} {g.user.last_name} {'дозволено' if g.can_arm else 'заборонено'} ставити будинок на охорону",
                  user_id=user.user_id)
    for field in ("first_name", "last_name"):
        if field in values:
            setattr(g.user, field, values[field])
    db.commit()
    return guest_out(db, g)


@router.patch("/{guest_id}/activate", response_model=GuestOut)
def activate_guest(home_id: int, guest_id: int, data: GuestActivate,
                   user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Активувати (або продовжити) доступ: діє з цієї миті на вказану тривалість."""
    get_owned_home(db, home_id, user)
    g = get_guest(db, home_id, guest_id)
    now = datetime.now()
    g.valid_from, g.valid_to, g.status = now, now + timedelta(minutes=data.duration_minutes), "активний"
    log_event(db, home_id, "зміна доступу",
              f"Активовано гостьовий доступ: {g.user.first_name} {g.user.last_name} на {duration_text(data.duration_minutes)}",
              user_id=user.user_id)
    db.commit()
    return guest_out(db, g)


@router.patch("/{guest_id}/deactivate", response_model=GuestOut)
def deactivate_guest(home_id: int, guest_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Деактивувати без видалення: обліковий запис і права зберігаються для наступного візиту."""
    get_owned_home(db, home_id, user)
    g = get_guest(db, home_id, guest_id)
    g.status = "скасований"
    log_event(db, home_id, "зміна доступу", f"Деактивовано гостьовий доступ: {g.user.first_name} {g.user.last_name}",
              user_id=user.user_id)
    db.commit()
    return guest_out(db, g)


@router.put("/{guest_id}/permissions", response_model=GuestOut)
def set_guest_permissions(home_id: int, guest_id: int, data: PermissionsIn,
                          user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    home = get_owned_home(db, home_id, user)
    g = get_guest(db, home_id, guest_id)
    granted = save_permissions(db, home, g.user_id, data.permissions)
    log_event(db, home_id, "зміна доступу",
              f"Оновлено права гостя {g.user.first_name} {g.user.last_name}: пристроїв — {granted}", user_id=user.user_id)
    db.commit()
    return guest_out(db, g)


@router.delete("/{guest_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_guest(home_id: int, guest_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    g = get_guest(db, home_id, guest_id)
    guest_user = g.user
    name = f"{guest_user.first_name} {guest_user.last_name}"
    db.execute(delete(DevicePermission).where(DevicePermission.user_id == guest_user.user_id))
    db.execute(update(EventLog).where(EventLog.user_id == guest_user.user_id).values(user_id=None))
    db.delete(g)
    db.flush()
    db.delete(guest_user)
    log_event(db, home_id, "зміна доступу", f"Видалено гостя: {name}", user_id=user.user_id)
    db.commit()
