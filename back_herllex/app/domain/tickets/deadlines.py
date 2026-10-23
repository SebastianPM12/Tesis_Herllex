from datetime import datetime, timedelta


def after_business_days(start: datetime, days: int) -> datetime:
    if days < 0:
        raise ValueError("days must be non-negative")
    deadline = start
    remaining = days
    while remaining:
        deadline += timedelta(days=1)
        if deadline.weekday() < 5:
            remaining -= 1
    return deadline
