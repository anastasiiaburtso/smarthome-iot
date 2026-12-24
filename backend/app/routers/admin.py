from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from ..constants import ROLE_ADMIN
from ..database import get_db
from ..deps import require_roles
from ..models import Device, DevicePermission, DeviceType, EventLog, FamilyMember, Guest, Home, User
from ..schemas import AdminUserOut, DeviceTypeIn, DeviceTypeOut, PlatformStats, UserActiveIn, UserOut

# Усі ендпоінти тут доступні лише адміністратору платформи
router = APIRouter(prefix="/api/admin", tags=["Адміністрування"])
admin_only = require_roles(ROLE_ADMIN)


def admin_user_out(u: User) -> AdminUserOut:
    homes = len(u.owner.homes) if u.owner else 0
    return AdminUserOut(**UserOut.model_validate(u).model_dump(), created_at=u.created_at, homes_count=homes)


def get_user_or_404(db, user_id) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Користувача не знайдено")
    return user


@router.get("/users", response_model=list[AdminUserOut])
def list_users(q: str | None = None, role: str | None = None,
               admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    users = db.scalars(select(User).order_by(User.user_id)).all()
    if role:
        users = [u for u in users if u.role == role]
    if q:  # пошук у Python, бо lower() у SQLite не працює з кирилицею
        needle = q.lower()
        users = [u for u in users if needle in f"{u.login} {u.first_name} {u.last_name}".lower()]
    return [admin_user_out(u) for u in users]


@router.patch("/users/{user_id}/active", response_model=AdminUserOut)
def set_active(user_id: int, data: UserActiveIn,
               admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    if user_id == admin.user_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Не можна заблокувати власний обліковий запис")
    user = get_user_or_404(db, user_id)
    user.is_active = data.is_active
    db.commit()
    return admin_user_out(user)


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    if user_id == admin.user_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Не можна видалити власний обліковий запис")
    user = get_user_or_404(db, user_id)
    if user.owner and user.owner.homes:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Користувач є власником будинків — заблокуйте його замість видалення")
    db.execute(delete(DevicePermission).where(DevicePermission.user_id == user_id))
    db.execute(delete(FamilyMember).where(FamilyMember.user_id == user_id))
    db.execute(delete(Guest).where(Guest.user_id == user_id))
    db.execute(update(EventLog).where(EventLog.user_id == user_id).values(user_id=None))  # історія лишається
    if user.owner:
        db.delete(user.owner)
    db.delete(user)
    db.commit()


@router.post("/device-types", response_model=DeviceTypeOut, status_code=status.HTTP_201_CREATED)
def create_type(data: DeviceTypeIn, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    if db.scalar(select(DeviceType).where(DeviceType.name == data.name)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Такий тип уже є")
    t = DeviceType(**data.model_dump())
    db.add(t)
    db.commit()
    return t


@router.put("/device-types/{type_id}", response_model=DeviceTypeOut)
def update_type(type_id: int, data: DeviceTypeIn, admin: User = Depends(admin_only),
                db: Session = Depends(get_db)):
    t = db.get(DeviceType, type_id)
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Тип не знайдено")
    clash = db.scalar(select(DeviceType).where(DeviceType.name == data.name, DeviceType.type_id != type_id))
    if clash:
        raise HTTPException(status.HTTP_409_CONFLICT, "Такий тип уже є")
    for field, value in data.model_dump().items():
        setattr(t, field, value)
    db.commit()
    return t


@router.delete("/device-types/{type_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_type(type_id: int, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    t = db.get(DeviceType, type_id)
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Тип не знайдено")
    if db.scalar(select(Device.device_id).where(Device.type_id == type_id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Тип використовується пристроями")
    db.delete(t)
    db.commit()


@router.get("/stats", response_model=PlatformStats)
def platform_stats(admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    by_role = dict(db.execute(select(User.role, func.count()).group_by(User.role)).all())
    day_ago = datetime.now() - timedelta(hours=24)

    def count(q):
        return db.scalar(q) or 0

    return PlatformStats(
        users_total=sum(by_role.values()), users_by_role=by_role,
        homes=count(select(func.count()).select_from(Home)),
        devices=count(select(func.count()).select_from(Device)),
        events_24h=count(select(func.count()).select_from(EventLog).where(EventLog.occurred_at >= day_ago)),
        incidents_24h=count(select(func.count()).select_from(EventLog).where(
            EventLog.occurred_at >= day_ago, EventLog.event_type == "інцидент")),
    )
