from datetime import datetime

from ..models import Guest

# Фактичний стан гостьового доступу (FR-09, FR-10)
STATE_ACTIVE, STATE_PENDING, STATE_EXPIRED, STATE_DISABLED = "діє", "очікує", "закінчився", "деактивовано"


def guest_state(g: Guest, now: datetime | None = None) -> str:
    now = now or datetime.now()
    if g.status == "скасований":
        return STATE_DISABLED
    if g.status == "завершений" or now > g.valid_to:
        return STATE_EXPIRED
    if now < g.valid_from:
        return STATE_PENDING
    return STATE_ACTIVE


def minutes_left(g: Guest, now: datetime | None = None) -> int:
    now = now or datetime.now()
    if guest_state(g, now) != STATE_ACTIVE:
        return 0
    return max(0, int((g.valid_to - now).total_seconds() // 60))


def duration_text(minutes: int) -> str:
    """5 → «5 хв», 90 → «1 год 30 хв», 4320 → «3 дн»."""
    days, rest = divmod(minutes, 1440)
    hours, mins = divmod(rest, 60)
    parts = [f"{days} дн" if days else "", f"{hours} год" if hours else "", f"{mins} хв" if mins else ""]
    return " ".join(p for p in parts if p) or "0 хв"
