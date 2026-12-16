"""Laying out syllabus text that a person pasted, or that was read from a picture.

Plain rules: headings, module numbers, unit numbers, hours and course outcomes are recognised
and put back in the shape the splitter shows. Words that arrive out of order stay out of order.
"""

import re

from .layout import _paragraphs
from .tidy import clean

_HEADING = re.compile(
    r"^(?P<heading>course\s+(?:objectives?|outcomes?|pre-?requisites?|description)|"
    r"pre-?requisites?(?:\s+courses?)?|term\s*work|tutorials?|"
    r"list\s+of\s+(?:experiments|tutorials|assignments)|(?:suggested\s+)?experiments|"
    r"laboratory(?:\s+work)?|assignments?|internal\s+assessment|"
    r"end\s+semester\s+exam(?:ination)?|assessment)\s*(?::\s*(?P<rest>.*))?$",
    re.I,
)
# The words a column heading of the module table is made of, on one line or several.
_HEAD_WORDS = {
    "module", "unit", "contents", "content", "details", "topics", "topic", "no", "of",
    "hrs", "hours", "co",
}
_UNIT = re.compile(r"^(?P<major>\d{1,2})\.(?P<minor>\d{1,2})(?![\d.])\s*(?P<text>.*)$")
_MODULE = re.compile(r"^(?:module\s*)?(?P<number>\d{1,2})(?:\s*[.):\-])?(?:\s+(?P<text>\D.*))?$", re.I)
_CO = r"CO\s?\d(?:\s*[,&]\s*(?:CO\s?)?\d)*"
# Hours and outcome at the end of a module's line. A bare number counts only when written "06".
_TAIL = re.compile(rf"^(?P<text>.*?)(?:\s+(?P<hours>\d{{1,2}})(?=\s+CO)|\s+(?P<padded>0\d))?(?:\s+(?P<co>{_CO}))?$")
_ONLY_CO = re.compile(rf"^{_CO}$")
_TOTAL = re.compile(r"^total\b\D*(?P<hours>\d+)?", re.I)


def _break_up(text: str) -> str:
    """A paste that lost its line breaks gets them back before units and headings."""
    text = re.sub(r"(?<=\S)[ \t]+(?=\d{1,2}\.\d{1,2}[ \t]+[A-Z])", "\n", text)
    text = re.sub(
        r"(?<=\S)[ \t]+(?=(?:Course (?:Objectives|Outcomes|Prerequisites?)|Term Work|CO\s?\d\s*[:\-]))",
        "\n", text,
    )
    # Module headings with their hours and outcome, and the total row.
    text = re.sub(rf"(?<=\S)[ \t]+(?=\d{{1,2}}[ \t]+[A-Z][^\n.]{{2,60}}?[ \t]+0\d[ \t]+CO\s?\d)", "\n", text)
    text = re.sub(r"(?<=\S)[ \t]+(?=Total[ \t]+\d)", "\n", text)
    return text


def _is_table_head(line: str) -> bool:
    words = re.findall(r"[a-z]+", line.lower())
    return bool(words) and set(words) <= _HEAD_WORDS


def _cell(text: str, span: int = 1) -> dict:
    return {"text": text, "span": span}


class _Table:
    def __init__(self):
        self.modules: list[dict] = []

    def add_module(self, number: int, text: str) -> None:
        tail = _TAIL.match(text)
        self.modules.append({
            "number": number, "title": tail["text"].strip(), "co": tail["co"] or "",
            "hours": tail["hours"] or tail["padded"] or "", "units": [],
        })

    def rows(self, total: str | None) -> list[list[dict]]:
        rows = [[_cell(t) for t in ("Module No.", "Unit No.", "Contents", "No of Hrs.", "CO")]]
        for m in self.modules:
            if m["number"]:
                rows.append([
                    _cell(str(m["number"])), _cell(m["title"], 2), _cell(m["hours"]), _cell(m["co"])
                ])
            for number, text in m["units"]:
                rows.append([_cell(""), _cell(number), _cell(text), _cell(""), _cell("")])
        if total is not None:
            rows.append([_cell("Total", 3), _cell(total), _cell("")])
        return rows


def blocks(text: str) -> list[dict]:
    found: list[dict] = []
    heading, prose = "", []
    table: _Table | None = None
    total: str | None = None

    def end_prose() -> None:
        nonlocal heading, prose
        if heading or prose:
            found.append({"kind": "text", "heading": heading, "lines": _paragraphs("\n".join(prose))})
        heading, prose = "", []

    def end_table() -> None:
        nonlocal table, total
        if table and table.modules:
            found.append({"kind": "table", "rows": table.rows(total)})
        table, total = None, None

    lines = [" ".join(line.split()) for line in clean(_break_up(text)).split("\n")]
    for line in (line for line in lines if line):
        if _is_table_head(line):
            if table is None:
                end_prose()
                table = _Table()
            continue
        if head := _HEADING.match(line):
            end_table()
            end_prose()
            heading = head["heading"]
            prose = [head["rest"]] if head["rest"] else []
            continue
        unit = _UNIT.match(line)
        if unit and table is None:
            # Units without a column heading: the line before may name their module.
            last = _MODULE.match(prose[-1]) if prose else None
            if int(unit["minor"]) != 1 and not last:
                prose.append(line)
                continue
            if last:
                prose.pop()
            end_prose()
            table = _Table()
            if last:
                table.add_module(int(last["number"]), last["text"] or "")
        if table is None:
            prose.append(line)
            continue

        module = table.modules[-1] if table.modules else None
        count = module["number"] if module else 0
        if ending := _TOTAL.match(line):
            total = ending["hours"] or ""
            end_table()
        elif unit and int(unit["major"]) in (count, count + 1):
            if int(unit["major"]) != count:
                table.add_module(int(unit["major"]), "")
            table.modules[-1]["units"].append([f"{unit['major']}.{unit['minor']}", unit["text"]])
        elif (
            (start := _MODULE.match(line))
            and int(start["number"]) == count + 1
            and (start["text"] or module is None or module["title"])
        ):
            table.add_module(count + 1, start["text"] or "")
        elif module and line.isdigit() and len(line) <= 2 and not module["hours"]:
            module["hours"] = line
        elif module and _ONLY_CO.match(line) and not module["co"]:
            module["co"] = line
        elif module and module["units"]:
            module["units"][-1][1] = f"{module['units'][-1][1]} {line}".strip()
        elif module:
            tail = _TAIL.match(line)
            module["title"] = f"{module['title']} {tail['text']}".strip()
            module["co"] = module["co"] or tail["co"] or ""
            module["hours"] = module["hours"] or tail["hours"] or tail["padded"] or ""
        else:
            table.add_module(0, line)
    end_table()
    end_prose()
    return found
