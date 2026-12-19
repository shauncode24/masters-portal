"""The user's words for a day ("next Friday", "25 Dec", "in two weeks") into a date.

Fixed rules, so the model never works out a date. Anything not understood gives None and the
user picks the date on the card.
"""

import calendar
import re
from datetime import date, timedelta

_DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
_MONTHS = ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")
_NUMBERS = {w: n for n, w in enumerate(
    ("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"))} | {"a": 1, "an": 1}
_MONTH = r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?"


def _add_months(day: date, months: int) -> date:
    year, month = divmod(day.year * 12 + day.month - 1 + months, 12)
    return date(year, month + 1, min(day.day, calendar.monthrange(year, month + 1)[1]))


def _named(day: str, month: str, year: str | None, today: date) -> date | None:
    number = _MONTHS.index(month[:3]) + 1
    try:
        found = date(int(year) if year else today.year, number, int(day))
        return found if year or found >= today else found.replace(year=today.year + 1)
    except ValueError:
        return None


def parse(phrase: str | None, today: date) -> date | None:
    text = " ".join((phrase or "").lower().replace(",", " ").split()).strip(".!?")
    text = re.sub(r"^(?:by|on|before|due|until|till) ", "", text)
    if not text:
        return None
    fixed = {
        "today": 0, "tonight": 0, "tomorrow": 1, "day after tomorrow": 2,
        "the day after tomorrow": 2, "next week": 7,
    }
    if text in fixed:
        return today + timedelta(days=fixed[text])
    if text == "next month":
        return _add_months(today, 1)
    if text in ("end of month", "end of the month", "month end"):
        return today.replace(day=calendar.monthrange(today.year, today.month)[1])
    if m := re.fullmatch(r"in (\d{1,3}|[a-z]+) (day|week|month)s?(?: time)?", text):
        count = int(m[1]) if m[1].isdigit() else _NUMBERS.get(m[1])
        if count is None:
            return None
        if m[2] == "month":
            return _add_months(today, count)
        return today + timedelta(days=count * (7 if m[2] == "week" else 1))
    if m := re.fullmatch(rf"(?:(next|this|coming) )?({'|'.join(_DAYS)})", text):
        ahead = (_DAYS.index(m[2]) - today.weekday()) % 7
        # "Friday" said on a Friday means the one in a week.
        return today + timedelta(days=ahead or (0 if m[1] == "this" else 7))
    try:
        if m := re.fullmatch(r"(\d{4})-(\d{1,2})-(\d{1,2})", text):
            return date(int(m[1]), int(m[2]), int(m[3]))
        # Day first, as written in India and Germany.
        if m := re.fullmatch(r"(\d{1,2})[/.](\d{1,2})[/.](\d{4})", text):
            return date(int(m[3]), int(m[2]), int(m[1]))
    except ValueError:
        return None
    if m := re.fullmatch(rf"(?:the )?(\d{{1,2}})(?:st|nd|rd|th)? (?:of )?{_MONTH}(?: (\d{{4}}))?", text):
        return _named(m[1], m[2], m[3], today)
    if m := re.fullmatch(rf"{_MONTH} (\d{{1,2}})(?:st|nd|rd|th)?(?: (\d{{4}}))?", text):
        return _named(m[2], m[1], m[3], today)
    return None
