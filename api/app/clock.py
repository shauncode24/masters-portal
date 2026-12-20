"""Today, where the person is. The server's clock is usually UTC, which is a day behind them
for part of every day east of Greenwich, so days left and overdue would be off by one."""

from contextvars import ContextVar
from datetime import date, datetime
from zoneinfo import ZoneInfo

# Set for each request from the browser's `X-Timezone` header.
zone: ContextVar[str | None] = ContextVar("zone", default=None)


def today() -> date:
    name = zone.get()
    if name:
        try:
            return datetime.now(ZoneInfo(name)).date()
        except (KeyError, ValueError, OSError):
            pass  # Not a zone this server knows.
    return date.today()
