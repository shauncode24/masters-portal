"""Units and their hours, read from a syllabus section's text.

Reads lines shaped like "2 Rank of Matrix and System of Equations 08 CO2": a unit number, a
title and the hours. Units must be numbered 1, 2, 3 in order, which keeps reference lists and
other numbered lines out. A section without such lines gives no units.
"""

import re
from dataclasses import dataclass

_HEAD = re.compile(
    r"^\s*(?P<number>\d{1,2})[.)]?\s+(?P<title>[A-Za-z(].*?)\s+(?P<hours>\d{1,2})"
    r"(?:\s+(?:CO\s*\d[\s,&CO\d]*))?\s*$"
)
_END = re.compile(r"^\s*(?:total\b|references?\b|#?\s*students should)", re.I)


_TOTAL = re.compile(r"^\s*total\b\D{0,20}?(\d{1,3})\b", re.I | re.M)


def printed_total(body: str) -> int | None:
    """The hours the module table says it adds up to."""
    found = _TOTAL.search(body)
    return int(found[1]) if found and int(found[1]) <= 120 else None


@dataclass
class Unit:
    number: int
    hours: int
    text: str


def read(body: str) -> list[Unit]:
    units: list[Unit] = []
    for line in body.splitlines():
        if units and _END.match(line):
            break
        found = _HEAD.match(line)
        if found and int(found["number"]) == len(units) + 1 and 0 < int(found["hours"]) <= 60:
            units.append(Unit(len(units) + 1, int(found["hours"]), found["title"]))
        elif units:
            units[-1].text += "\n" + line
    return units
