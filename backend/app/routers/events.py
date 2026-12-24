from datetime import date, datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..constants import ROLE_GUEST
from ..database import get_db
from ..deps import get_accessible_home, get_current_user
from ..models import EventLog, User
from ..schemas import EventOut
from ..services.events import event_out

router = APIRouter(tags=["Журнал подій"])

EventType = Literal["виконання сценарію", "команда", "інцидент", "зміна доступу"]


@router.get("/api/homes/{home_id}/events", response_model=list[EventOut])
def list_events(home_id: int,
                event_type: EventType | None = None,
                device_id: int | None = None,
                date_from: date | None = None,
                date_to: date | None = None,
                limit: int = Query(100, ge=1, le=500),
                offset: int = Query(0, ge=0),
                user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_accessible_home(db, home_id, user)
    if user.role == ROLE_GUEST:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Журнал недоступний для гостя")

    q = select(EventLog).where(EventLog.home_id == home_id)
    if event_type:
        q = q.where(EventLog.event_type == event_type)
    if device_id:
        q = q.where(EventLog.device_id == device_id)
    if date_from:
        q = q.where(EventLog.occurred_at >= datetime.combine(date_from, time.min))
    if date_to:  # включно з усім днем date_to
        q = q.where(EventLog.occurred_at < datetime.combine(date_to + timedelta(days=1), time.min))
    q = q.order_by(EventLog.occurred_at.desc()).limit(limit).offset(offset)
    return [event_out(e) for e in db.scalars(q)]
