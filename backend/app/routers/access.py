from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..constants import ROLE_FAMILY
from ..database import get_db
from ..deps import get_current_user, get_owned_home
from ..models import Device, DevicePermission, EventLog, FamilyMember, User
from ..schemas import MemberCreate, MemberOut, MemberUpdate, PermissionItem, PermissionsIn
from ..security import hash_password
from ..services.events import log_event

# Керування доступом до будинку (FR-02, FR-03): лише власник
router = APIRouter(prefix="/api/homes/{home_id}/members", tags=["Доступ"])


def member_out(db: Session, m: FamilyMember, home_id: int) -> MemberOut:
    perms = db.scalars(
        select(DevicePermission)
        .join(Device, Device.device_id == DevicePermission.device_id)
        .where(DevicePermission.user_id == m.user_id, Device.home_id == home_id)
    ).all()
    u = m.user
    return MemberOut(
        member_id=m.member_id, user_id=u.user_id, login=u.login, first_name=u.first_name, last_name=u.last_name,
        relation=m.relation, can_change_mode=m.can_change_mode, receives_alerts=m.receives_alerts,
        is_active=u.is_active, joined_at=m.joined_at,
        permissions=[PermissionItem(device_id=p.device_id, can_view=p.can_view, can_control=p.can_control) for p in perms],
    )


def get_member(db: Session, home_id: int, member_id: int) -> FamilyMember:
    m = db.get(FamilyMember, member_id)
    if m is None or m.home_id != home_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Члена сім’ї не знайдено")
    return m


@router.get("", response_model=list[MemberOut])
def list_members(home_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    members = db.scalars(select(FamilyMember).where(FamilyMember.home_id == home_id).order_by(FamilyMember.joined_at)).all()
    return [member_out(db, m, home_id) for m in members]


@router.post("", response_model=MemberOut, status_code=status.HTTP_201_CREATED)
def add_member(home_id: int, data: MemberCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    email = data.email.lower()
    if db.scalar(select(User).where(User.login == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Користувач з таким email уже існує")
    # Власник створює обліковий запис члена сім'ї та прив'язує його до будинку
    member_user = User(login=email, password_hash=hash_password(data.password),
                       first_name=data.first_name, last_name=data.last_name, role=ROLE_FAMILY)
    db.add(member_user)
    db.flush()
    m = FamilyMember(user_id=member_user.user_id, home_id=home_id, relation=data.relation,
                     can_change_mode=data.can_change_mode)
    db.add(m)
    log_event(db, home_id, "зміна доступу",
              f"Додано члена сім’ї: {data.first_name} {data.last_name} ({data.relation})", user_id=user.user_id)
    db.commit()
    return member_out(db, m, home_id)


@router.put("/{member_id}", response_model=MemberOut)
def update_member(home_id: int, member_id: int, data: MemberUpdate,
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    m = get_member(db, home_id, member_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(m, field, value)
    db.commit()
    return member_out(db, m, home_id)


@router.put("/{member_id}/permissions", response_model=MemberOut)
def set_permissions(home_id: int, member_id: int, data: PermissionsIn,
                    user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Повністю замінює права члена сім'ї на пристрої цього будинку."""
    home = get_owned_home(db, home_id, user)
    m = get_member(db, home_id, member_id)
    home_devices = {d.device_id for d in home.devices}
    unknown = [p.device_id for p in data.permissions if p.device_id not in home_devices]
    if unknown:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Пристрої не належать будинку: {unknown}")

    db.execute(delete(DevicePermission).where(
        DevicePermission.user_id == m.user_id, DevicePermission.device_id.in_(home_devices)))
    granted = 0
    for p in data.permissions:
        can_view = p.can_view or p.can_control  # керувати без перегляду неможливо
        if can_view:
            db.add(DevicePermission(user_id=m.user_id, device_id=p.device_id, can_view=True, can_control=p.can_control))
            granted += 1
    log_event(db, home_id, "зміна доступу",
              f"Оновлено права для {m.user.first_name} {m.user.last_name}: пристроїв — {granted}", user_id=user.user_id)
    db.commit()
    return member_out(db, m, home_id)


@router.delete("/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(home_id: int, member_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    m = get_member(db, home_id, member_id)
    member_user = m.user
    name = f"{member_user.first_name} {member_user.last_name}"
    db.execute(delete(DevicePermission).where(DevicePermission.user_id == member_user.user_id))
    db.execute(update(EventLog).where(EventLog.user_id == member_user.user_id).values(user_id=None))
    db.delete(m)
    db.flush()
    db.delete(member_user)  # обліковий запис члена сім'ї існує лише в межах цього будинку
    log_event(db, home_id, "зміна доступу", f"Видалено члена сім’ї: {name}", user_id=user.user_id)
    db.commit()
