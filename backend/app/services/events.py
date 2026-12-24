from ..models import EventLog
from ..schemas import EventOut


def log_event(db, home_id: int, event_type: str, description: str, *,
              result: str = "успіх", device_id: int | None = None, user_id: int | None = None,
              notification_status: str | None = None, alarm_status: str | None = None) -> EventLog:
    """Додає запис у журнал подій (FR-12). Commit робить код, що викликає."""
    event = EventLog(
        home_id=home_id, event_type=event_type, description=description, result=result,
        device_id=device_id, user_id=user_id,
        notification_status=notification_status, alarm_status=alarm_status,
    )
    db.add(event)
    return event


def event_out(e: EventLog) -> EventOut:
    """Запис журналу → відповідь API з іменами пристрою та користувача."""
    return EventOut(
        event_id=e.event_id, event_type=e.event_type, occurred_at=e.occurred_at,
        description=e.description, result=e.result,
        notification_status=e.notification_status, alarm_status=e.alarm_status,
        device_id=e.device_id, device_name=e.device.name if e.device else None,
        user_name=f"{e.user.first_name} {e.user.last_name}" if e.user else None,
    )
