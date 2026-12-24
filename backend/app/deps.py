import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from datetime import datetime

from sqlalchemy import select

from .constants import ROLE_FAMILY, ROLE_GUEST, ROLE_OWNER
from .models import FamilyMember, Guest, Home

from .database import get_db
from .models import User
from .security import decode_token
from .models import Device, DevicePermission, FamilyMember, Guest, Home

# Каже FastAPI: токен береться із заголовка Authorization: Bearer <токен>
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Недійсний або прострочений токен",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(token)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise error
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise error
    return user


# Фабрика перевірок ролі: Depends(require_roles("власник")) пропустить лише власника
def require_roles(*roles: str):
    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Недостатньо прав")
        return user
    return checker


def get_accessible_home(db: Session, home_id: int, user: User) -> Home:
    """Повертає будинок, якщо користувач має до нього доступ; інакше 404."""
    not_found = HTTPException(status.HTTP_404_NOT_FOUND, "Будинок не знайдено")
    home = db.get(Home, home_id)
    if home is None:
        raise not_found

    if user.role == ROLE_OWNER and home.owner.user_id == user.user_id:
        return home

    if user.role == ROLE_FAMILY:
        member = db.scalar(select(FamilyMember).where(
            FamilyMember.user_id == user.user_id, FamilyMember.home_id == home_id))
        if member:
            return home

    if user.role == ROLE_GUEST:
        guest = db.scalar(select(Guest).where(
            Guest.user_id == user.user_id, Guest.home_id == home_id))
        # Гість має доступ лише в межах терміну дії (FR-09, FR-10)
        if guest and guest.status == "активний" and guest.valid_from <= datetime.now() <= guest.valid_to:
            return home

    raise not_found


def get_owned_home(db: Session, home_id: int, user: User) -> Home:
    """Те саме, але дію дозволено лише власнику будинку."""
    home = get_accessible_home(db, home_id, user)
    if user.role != ROLE_OWNER:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Дія доступна лише власнику будинку")
    return home


def get_device_for_user(db: Session, device_id: int, user: User,
                        need_control: bool = False) -> tuple[Device, bool]:
    """Повертає (пристрій, чи може керувати). Немає доступу → 404, немає права керувати → 403."""
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Пристрій не знайдено")
    get_accessible_home(db, device.home_id, user)  # сам кине 404, якщо будинок чужий

    if user.role == ROLE_OWNER:
        return device, True

    perm = db.get(DevicePermission, (user.user_id, device_id))  # складений ключ
    if perm is None or not perm.can_view:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Пристрій не знайдено")
    if need_control and not perm.can_control:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Немає права керувати цим пристроєм")
    return device, perm.can_control