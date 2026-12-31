from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..constants import ROLE_FAMILY, ROLE_GUEST, ROLE_OWNER
from ..database import get_db
from ..deps import get_current_user
from ..models import FamilyMember, Guest, Owner, User
from ..schemas import RegisterIn, TokenOut, UserOut
from ..security import create_access_token, hash_password, verify_password
from ..services.guests import STATE_DISABLED, STATE_EXPIRED, STATE_PENDING, guest_state, minutes_left

router = APIRouter(prefix="/api/auth", tags=["Авторизація"])


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(User).where(User.login == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Користувач з таким email уже існує")

    # Реєструється завжди власник: user + запис owner (зв'язок 1:0..1 з ЛР-4)
    user = User(
        login=email,
        password_hash=hash_password(data.password),
        first_name=data.first_name,
        last_name=data.last_name,
        role=ROLE_OWNER,
    )
    user.owner = Owner(phone=data.phone, pin_code_hash=hash_password(data.pin))
    db.add(user)
    db.commit()  # обидва записи зберігаються однією транзакцією

    return TokenOut(access_token=create_access_token(user.user_id, user.role), role=user.role)


@router.post("/login", response_model=TokenOut)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    # Стандарт OAuth2 називає поле «username»; у нас туди вводять email
    user = db.scalar(select(User).where(User.login == form.username.lower()))
    if user is None or not verify_password(form.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Невірний email або пароль")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Обліковий запис заблоковано")
    if user.role == ROLE_GUEST:
        # Гість входить лише тоді, коли власник активував доступ і термін ще діє
        guest = db.scalar(select(Guest).where(Guest.user_id == user.user_id))
        state = guest_state(guest) if guest else STATE_DISABLED
        if state == STATE_DISABLED:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Гостьовий доступ деактивовано власником будинку")
        if state == STATE_EXPIRED:
            raise HTTPException(status.HTTP_403_FORBIDDEN,
                                f"Термін гостьового доступу закінчився {guest.valid_to:%d.%m.%Y о %H:%M}")
        if state == STATE_PENDING:
            raise HTTPException(status.HTTP_403_FORBIDDEN, f"Гостьовий доступ почне діяти {guest.valid_from:%d.%m.%Y о %H:%M}")
    return TokenOut(access_token=create_access_token(user.user_id, user.role), role=user.role)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    out = UserOut.model_validate(user)
    if user.role == ROLE_OWNER:
        out.can_arm = True
    elif user.role == ROLE_FAMILY:
        member = db.scalar(select(FamilyMember).where(FamilyMember.user_id == user.user_id))
        out.can_arm = bool(member and member.can_change_mode)
    if user.role == ROLE_GUEST:
        guest = db.scalar(select(Guest).where(Guest.user_id == user.user_id))
        out.access_until = guest.valid_to if guest else None
        out.access_minutes_left = minutes_left(guest) if guest else 0
        out.can_arm = bool(guest and guest.can_arm)
    return out
