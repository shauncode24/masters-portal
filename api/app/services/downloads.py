"""Files to open elsewhere: the calendar (.ics) and the expenses (.csv)."""

import csv
import io
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from ..schemas_finance import ExpenseOut
from ..schemas_planner import CalendarItem


def _text(value: str) -> str:
    for old, new in (("\\", "\\\\"), (";", "\\;"), (",", "\\,"), ("\r", ""), ("\n", "\\n")):
        value = value.replace(old, new)
    return value


def _fold(line: str) -> str:
    # Lines are limited to 75 bytes; 70 characters leaves room for accents.
    return "\r\n ".join(line[i : i + 70] for i in range(0, len(line), 70)) or line


def calendar(items: list[CalendarItem]) -> str:
    stamp = f"{datetime.now(UTC):%Y%m%dT%H%M%SZ}"
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ascendence//Masters portal//EN"]
    for item in items:
        lines += ["BEGIN:VEVENT", f"UID:{item.key}@departure", f"DTSTAMP:{stamp}"]
        if item.time:
            local = datetime.combine(item.date, item.time, ZoneInfo(item.timezone or "UTC"))
            lines.append(f"DTSTART:{local.astimezone(UTC):%Y%m%dT%H%M%SZ}")
        else:
            lines.append(f"DTSTART;VALUE=DATE:{item.date:%Y%m%d}")
            lines.append(f"DTEND;VALUE=DATE:{item.date + timedelta(days=1):%Y%m%d}")
        lines.append(f"SUMMARY:{_text(item.title)}")
        if item.subtitle:
            lines.append(f"DESCRIPTION:{_text(item.subtitle)}")
        lines.append("END:VEVENT")
    lines.append("END:VCALENDAR")
    return "\r\n".join(_fold(line) for line in lines) + "\r\n"


def _cell(value) -> str:
    text = "" if value is None else str(value)
    # A spreadsheet would run a cell that starts like a formula.
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def expenses(rows: list[ExpenseOut], currency: str) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Date", "Title", "Category", "Stage", "Status", "Country", "Amount",
                     "Currency", f"In {currency}", "Notes"])
    for row in rows:
        writer.writerow([_cell(v) for v in (
            row.expense_date, row.title, row.category, row.stage, row.status, row.country, row.amount,
            row.currency, row.converted.amount, row.notes,
        )])
    return output.getvalue()
