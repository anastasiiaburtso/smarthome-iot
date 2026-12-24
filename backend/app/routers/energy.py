from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from ..constants import ROLE_GUEST
from ..database import get_db
from ..deps import get_accessible_home, get_current_user, get_device_for_user
from ..models import User
from ..schemas import DeviceStats, EnergyReport
from ..services.energy import device_stats, energy_report

router = APIRouter(tags=["Енергоспоживання"])


@router.get("/api/homes/{home_id}/energy", response_model=EnergyReport)
def get_energy(home_id: int, days: int = Query(7, ge=1, le=31),
               user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    home = get_accessible_home(db, home_id, user)
    if user.role == ROLE_GUEST:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Недоступно для гостя")
    return energy_report(db, home, days)


@router.get("/api/devices/{device_id}/stats", response_model=DeviceStats)
def get_device_stats(device_id: int, hours: int = Query(24, ge=1, le=24 * 31),
                     user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_device_for_user(db, device_id, user)
    return device_stats(db, device_id, hours)
