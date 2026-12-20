from datetime import datetime
from zoneinfo import ZoneInfo

from app import clock


def today_in(name: str | None):
    token = clock.zone.set(name)
    try:
        return clock.today()
    finally:
        clock.zone.reset(token)


def test_today_follows_the_callers_time_zone():
    # 26 hours apart, so the two are never on the same day.
    east, west = today_in("Pacific/Kiritimati"), today_in("Etc/GMT+12")
    assert east > west
    assert east == datetime.now(ZoneInfo("Pacific/Kiritimati")).date()


def test_an_unknown_zone_falls_back_to_the_server():
    assert today_in("Not/AZone") == today_in(None)
