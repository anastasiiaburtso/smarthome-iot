from ..models import EventLog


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