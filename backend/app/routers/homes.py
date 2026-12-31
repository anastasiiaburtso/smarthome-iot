from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..constants import ROLE_FAMILY, ROLE_GUEST, ROLE_OWNER
from ..database import get_db
from ..deps import get_accessible_home, get_current_user, get_owned_home, require_roles
from ..models import EventLog, FamilyMember, Guest, Home, Room, Scenario, User
from ..schemas import HomeCreate, HomeOut, HomeUpdate, ModeChange
from ..security import verify_password
from ..services.devices import STATE_LOCKED, apply_action, is_lock, latest_telemetry

MODE_HOME, MODE_AWAY, MODE_ARMED = "Вдома", "Немає вдома", "Охорона"
from ..services.events import log_event

router = APIRouter(prefix="/api/homes", tags=["Будинки"])


@router.get("", response_model=list[HomeOut])
def list_homes(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Будинки, доступні поточному користувачу (для перемикача в шапці)."""
    if user.role == ROLE_OWNER:
        return user.owner.homes

    # Член сім'ї або гість прив'язаний рівно до одного будинку
    link = None
    if user.role == ROLE_FAMILY:
        link = db.scalar(select(FamilyMember).where(FamilyMember.user_id == user.user_id))
    elif user.role == ROLE_GUEST:
        link = db.scalar(select(Guest).where(Guest.user_id == user.user_id))
    if link is None:
        return []
    try:
        return [get_accessible_home(db, link.home_id, user)]
    except HTTPException:  # наприклад, гостьовий доступ уже завершився
        return []


@router.post("", response_model=HomeOut, status_code=status.HTTP_201_CREATED)
def create_home(data: HomeCreate, user: User = Depends(require_roles(ROLE_OWNER)),
                db: Session = Depends(get_db)):
    home = Home(owner_id=user.owner.owner_id, name=data.name, address=data.address,
                tariff_uah_kwh=data.tariff_uah_kwh)
    # Прибираємо порожні назви та дублікати, зберігаючи порядок
    for name in dict.fromkeys(r.strip() for r in data.rooms if r.strip()):
        home.rooms.append(Room(name=name))
    db.add(home)
    db.commit()
    return home


@router.get("/{home_id}", response_model=HomeOut)
def get_home(home_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_accessible_home(db, home_id, user)


@router.put("/{home_id}", response_model=HomeOut)
def update_home(home_id: int, data: HomeUpdate, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    home = get_owned_home(db, home_id, user)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(home, field, value)
    db.commit()
    return home


@router.delete("/{home_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_home(home_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    home = get_owned_home(db, home_id, user)
    if home.devices:
        raise HTTPException(status.HTTP_409_CONFLICT, "Спершу видаліть пристрої будинку")
    has_people = db.scalar(select(FamilyMember.member_id).where(FamilyMember.home_id == home_id)) \
        or db.scalar(select(Guest.guest_id).where(Guest.home_id == home_id))
    if has_people:
        raise HTTPException(status.HTTP_409_CONFLICT, "Спершу видаліть членів сім’ї та гостей")

    # Видаляємо залежні записи, бо зовнішні ключі не дозволять видалити будинок
    db.execute(delete(EventLog).where(EventLog.home_id == home_id))
    for scenario in db.scalars(select(Scenario).where(Scenario.home_id == home_id)).all():
        db.delete(scenario)
    for room in list(home.rooms):
        db.delete(room)
    db.delete(home)
    db.commit()


@router.patch("/{home_id}/mode", response_model=HomeOut)
def change_mode(home_id: int, data: ModeChange, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    home = get_accessible_home(db, home_id, user)

    # Правила зміни режиму:
    #  • власник — будь-який режим;
    #  • член сім'ї (з дозволом can_change_mode) і гість (з дозволом can_arm) — лише ставлять будинок
    #    на охорону і знімають з неї; зняття з охорони переводить будинок у «Немає вдома».
    #    У «Вдома» (і з «Вдома» в «Немає вдома») будинок переводить тільки власник.
    if user.role != ROLE_OWNER:
        if user.role == ROLE_FAMILY:
            member = db.scalar(select(FamilyMember).where(FamilyMember.user_id == user.user_id))
            allowed = bool(member and member.can_change_mode)
        elif user.role == ROLE_GUEST:
            guest = db.scalar(select(Guest).where(Guest.user_id == user.user_id))
            allowed = bool(guest and guest.can_arm)
        else:
            allowed = False
        if not allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Немає права ставити будинок на охорону")
        arming = data.mode == MODE_ARMED
        disarming = home.mode == MODE_ARMED and data.mode == MODE_AWAY
        if not (arming or disarming) and data.mode != home.mode:
            raise HTTPException(status.HTTP_403_FORBIDDEN,
                                "Режими «Вдома» і «Немає вдома» змінює лише власник. Ви можете поставити будинок на охорону або зняти з неї")

    # Увімкнення або вимкнення охорони підтверджується PIN-кодом власника
    if MODE_ARMED in (data.mode, home.mode) and data.mode != home.mode:
        if not data.pin or not verify_password(data.pin, home.owner.pin_code_hash):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Невірний PIN-код")

    if data.mode != home.mode:
        old_mode = home.mode
        home.mode = data.mode
        home.mode_changed_at = datetime.now()
        log_event(db, home_id, "команда", f"Режим будинку: «{old_mode}» → «{data.mode}»",
                  user_id=user.user_id)
        # Коли вдома нікого немає (або увімкнено охорону) — усі замки замикаються автоматично
        if data.mode in (MODE_AWAY, MODE_ARMED):
            locked = []
            for device in home.devices:
                last = latest_telemetry(db, device.device_id)
                if is_lock(device.type) and (last is None or (last.is_online and last.state != STATE_LOCKED)):
                    apply_action(db, device, "замкнути", None)
                    locked.append(device.name)
            if locked:
                log_event(db, home_id, "команда", f"Автоматично замкнено: {', '.join(locked)} (режим «{data.mode}»)",
                          user_id=user.user_id)
        db.commit()
    return home
