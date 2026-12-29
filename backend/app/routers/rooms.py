from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_accessible_home, get_current_user, get_owned_home
from ..models import Room, User
from ..schemas import RoomIn, RoomOut

# {home_id} у префіксі: кімнати завжди належать конкретному будинку
router = APIRouter(prefix="/api/homes/{home_id}/rooms", tags=["Кімнати"])


def room_out(room: Room) -> RoomOut:
    return RoomOut(room_id=room.room_id, name=room.name, floor=room.floor, device_count=len(room.devices))


def get_room(db: Session, home_id: int, room_id: int) -> Room:
    room = db.get(Room, room_id)
    if room is None or room.home_id != home_id:  # кімната іншого будинку = «не знайдено»
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Кімнату не знайдено")
    return room


def check_unique(home, name: str, exclude_id: int | None = None):
    for r in home.rooms:
        if r.name.lower() == name.lower() and r.room_id != exclude_id:
            raise HTTPException(status.HTTP_409_CONFLICT, "Кімната з такою назвою вже є")


@router.get("", response_model=list[RoomOut])
def list_rooms(home_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    home = get_accessible_home(db, home_id, user)
    return [room_out(r) for r in sorted(home.rooms, key=lambda r: (r.floor, r.name))]


@router.post("", response_model=RoomOut, status_code=status.HTTP_201_CREATED)
def create_room(home_id: int, data: RoomIn, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    home = get_owned_home(db, home_id, user)
    name = data.name.strip()
    check_unique(home, name)
    room = Room(home_id=home_id, name=name, floor=data.floor)
    db.add(room)
    db.commit()
    return room_out(room)


@router.put("/{room_id}", response_model=RoomOut)
def rename_room(home_id: int, room_id: int, data: RoomIn, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    home = get_owned_home(db, home_id, user)
    room = get_room(db, home_id, room_id)
    name = data.name.strip()
    check_unique(home, name, exclude_id=room_id)
    room.name = name
    room.floor = data.floor
    db.commit()
    return room_out(room)


@router.delete("/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_room(home_id: int, room_id: int, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    get_owned_home(db, home_id, user)
    room = get_room(db, home_id, room_id)
    if room.devices:
        raise HTTPException(status.HTTP_409_CONFLICT, "У кімнаті є пристрої — спершу перенесіть або видаліть їх")
    db.delete(room)
    db.commit()
