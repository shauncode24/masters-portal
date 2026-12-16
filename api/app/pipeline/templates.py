"""Declarative issuer templates: how to recognise a document and where its values are.

See api/templates/README.md for the format.
"""

import re
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .read import Line, Page

Kind = Literal["school10", "school12", "semester", "test", "aps"]

# What a template may fill, per kind of document, and how each value is read.
FIELDS: dict[str, dict[str, str]] = {
    "school10": {
        "board": "text", "institution": "text", "stream": "text",
        "end_year": "int", "printed_percentage": "number",
    },
    "semester": {"printed_gpa": "number"},
    "test": {"test_date": "date", "expiry_date": "date", "score": "text"},
    "aps": {"issued_on": "date", "certificate_number": "text"},
}
FIELDS["school12"] = FIELDS["school10"]
ROW_FIELDS: dict[str, dict[str, str]] = {
    "school10": {
        "code": "text", "name": "text", "marks": "number", "maximum": "number", "grade": "text",
    },
    "semester": {
        "code": "text", "name": "text", "grade": "text", "marks": "number",
        "maximum": "number", "credits": "number", "grade_points": "number",
    },
}
ROW_FIELDS["school12"] = ROW_FIELDS["school10"]


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Match(_Model):
    all: list[str] = []
    any: list[str] = []


class FieldRule(_Model):
    field: str
    pattern: str
    date_format: str = "%d/%m/%Y"


class RowRule(_Model):
    # Applied to each text line, with named groups such as (?P<name>...) and (?P<marks>...).
    pattern: str | None = None
    # Only lines after `start` and before `end` are tried.
    start: str | None = None
    end: str | None = None
    # For ruled tables in text PDFs: field name to the header text of its column.
    table: dict[str, str] | None = None
    # For ruled tables on scans: field name to its column (or columns, first value wins),
    # counted from 0 in a table of `grid_columns`. Needs a `repair` shape for the code, which
    # tells course rows from headings.
    grid: dict[str, int | list[int]] | None = None
    grid_columns: int = 0
    # The column that prints credits times grade points, to check each row against.
    product_column: int | None = None
    # A mark beside the credits of a course that counts for credit only, not for the average.
    credit_only: str | None = None
    # The grades that can be printed; anything else read in a grade column is dropped.
    grades: list[str] = []
    # Field name to a regular expression its value must fully match. OCR mistakes a 0 for a U
    # or a 1 for an L; a value is repaired toward its shape only when exactly one repair fits.
    repair: dict[str, str] = {}
    # A line of capitalised words just after a row, with no row of its own, finishes its name.
    continued: bool = False


class SectionRule(_Model):
    name: str
    pattern: str
    # The shape the score must have; see `repair` on rows.
    repair: str | None = None


class Totals(_Model):
    marks: str | None = None
    credits: str | None = None
    # A test report's printed total, checked against the sum of its section scores.
    sections: str | None = None


class Template(_Model):
    name: str
    kind: Kind
    # For test reports: the test this template reads.
    test_name: str | None = None
    match: Match
    fields: list[FieldRule] = []
    rows: RowRule | None = None
    sections: list[SectionRule] = []
    totals: Totals = Field(default_factory=Totals)
    # Used for rows when the marksheet does not print a maximum on each.
    maximum: Decimal | None = None

    @model_validator(mode="after")
    def check(self):
        if not (self.match.all or self.match.any):
            raise ValueError("a template needs something to match on")
        allowed = FIELDS[self.kind]
        for rule in self.fields:
            if rule.field not in allowed:
                raise ValueError(f"{rule.field} is not a field of {self.kind}")
        columns = ROW_FIELDS.get(self.kind, {})
        if self.rows:
            if not columns:
                raise ValueError(f"{self.kind} documents have no rows")
            used = set(self.rows.table or {}) | set(self.rows.grid or {})
            if self.rows.grid and "code" not in self.rows.repair:
                raise ValueError("grid rows need a repair shape for the code")
            if self.rows.pattern:
                used |= set(re.compile(self.rows.pattern).groupindex)
            if "name" not in used or not used <= set(columns):
                raise ValueError(f"rows need a name, and only these: {', '.join(columns)}")
            for shape in self.rows.repair.values():
                re.compile(shape)
            if not set(self.rows.repair) <= used:
                raise ValueError("repair names a field that the rows do not have")
        if self.sections and self.kind != "test":
            raise ValueError("only test reports have sections")
        for section in self.sections:
            if section.repair:
                re.compile(section.repair)
        return self


@dataclass(frozen=True)
class Found:
    value: object
    text: str
    page: int
    confidence: float
    # Set when the value could not be read as the expected type, or breaks a rule.
    problem: str | None = None


@dataclass
class Extraction:
    fields: dict[str, Found] = field(default_factory=dict)
    rows: list[dict[str, Found]] = field(default_factory=list)
    sections: list[tuple[str, Found]] = field(default_factory=list)
    # Document-wide checks that failed, such as a total that does not add up.
    problems: list[str] = field(default_factory=list)


def load_templates(directory: Path) -> list[Template]:
    """A broken template stops the program here, not halfway through someone's upload."""
    return [
        Template.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
        for path in sorted(directory.glob("*.yaml"))
    ]


def kind_of(slot: str) -> str | None:
    """The kind of document an upload slot expects, if anything is read from it."""
    kind = slot.split(":")[0]
    return kind if kind in FIELDS else None


def _search(pattern: str, text: str) -> re.Match | None:
    return re.search(pattern, text, re.IGNORECASE)


def classify(templates: list[Template], lines: list[Line]) -> Template | None:
    """The template with the most matching phrases, among those that qualify."""
    text = "\n".join(line.text for line in lines)
    best, best_score = None, 0
    for template in templates:
        every = [bool(_search(p, text)) for p in template.match.all]
        some = [bool(_search(p, text)) for p in template.match.any]
        if not all(every) or (some and not any(some)):
            continue
        score = sum(every) + sum(some)
        if score > best_score:
            best, best_score = template, score
    return best


def _convert(text: str, kind: str, date_format: str = "") -> object:
    if kind == "number":
        return Decimal(text.replace(",", "").rstrip("%"))
    if kind == "int":
        return int(text)
    if kind == "date":
        return datetime.strptime(text, date_format).date()
    return " ".join(text.split())


def _found(text: str, kind: str, line: Line, date_format: str = "") -> Found:
    try:
        value, problem = _convert(text, kind, date_format), None
    except (ValueError, InvalidOperation):
        value, problem = None, f"'{text}' could not be read as a {kind}."
    return Found(value, text, line.page, round(line.confidence, 2), problem)


def _first(pattern: str, lines: list[Line]) -> tuple[re.Match, Line] | None:
    for line in lines:
        if match := _search(pattern, line.text):
            return match, line
    return None


def _group(match: re.Match) -> str:
    return (match.group(1) if match.groups() else match.group(0)).strip()


# Characters that OCR takes for one another. A value is only changed along these.
_LOOKALIKES = ("0OQDU", "1IilLt|", "5S", "8B", "2Z", "6G", "9g", ".,:;")
_SWAPS = {c: [o for o in group if o != c] for group in _LOOKALIKES for c in group}
_MAX_REPAIRS = 2


def _repair(text: str, shape: str) -> str:
    """`text` made to fit `shape`, if only one way fits.

    A character may be swapped for a lookalike (up to two), and a decimal point that OCR
    dropped may be put back ("45" is "4.5" when the shape is a score such as 4.5).
    """
    if re.fullmatch(shape, text):
        return text
    fits: set[str] = set()

    def walk(chars: list[str], start: int, left: int) -> None:
        if re.fullmatch(shape, "".join(chars)):
            fits.add("".join(chars))
            return
        if left == 0:
            return
        for i in range(start, len(chars)):
            old = chars[i]
            for other in _SWAPS.get(old, ()):
                chars[i] = other
                walk(chars, i + 1, left - 1)
            chars[i] = old

    walk(list(text), 0, _MAX_REPAIRS)
    if "." not in text:
        for i in range(1, len(text)):
            walk(list(text[:i] + "." + text[i:]), 0, _MAX_REPAIRS - 1)
    return next(iter(fits)) if len(fits) == 1 else text


_CONTINUATION = re.compile(r"[A-Z][a-z]+(?: [A-Z][a-z]+)*")


def _line_rows(rule: RowRule, kind: str, lines: list[Line]) -> list[dict[str, Found]]:
    rows: list[dict[str, Found]] = []
    active = rule.start is None
    after_row = False
    for line in lines:
        if not active:
            active = bool(_search(rule.start, line.text))
            continue
        if rule.end and _search(rule.end, line.text):
            active = rule.start is None
            if not active:
                continue
            break
        if match := _search(rule.pattern, line.text):
            row = {}
            for name, text in match.groupdict().items():
                if text and text.strip():
                    text = text.strip()
                    if shape := rule.repair.get(name):
                        text = _repair(text, shape)
                    row[name] = _found(text, ROW_FIELDS[kind][name], line)
            rows.append(row)
            after_row = True
            continue
        if rule.continued and after_row and rows and (tail := _CONTINUATION.match(line.text.strip())):
            name = rows[-1].get("name")
            if name:
                rows[-1]["name"] = _found(f"{name.text} {tail.group(0)}", "text", line)
        after_row = False
    return rows


def _table_rows(rule: RowRule, kind: str, pages: list[Page]) -> list[dict[str, Found]]:
    rows = []
    for page in pages:
        for table in page.tables:
            columns: dict[str, int] = {}
            for cells in table:
                if not columns:
                    header = [c.casefold() for c in cells]
                    found = {
                        name: next(
                            (i for i, c in enumerate(header) if title.casefold() in c), None
                        )
                        for name, title in rule.table.items()
                    }
                    if all(i is not None for i in found.values()):
                        columns = found
                    continue
                source = Line(page.number, " ".join(cells), 100.0)
                row = {
                    name: _found(cells[i], ROW_FIELDS[kind][name], source)
                    for name, i in columns.items()
                    if i < len(cells) and cells[i].strip()
                }
                if "name" in row and len(row) > 1:
                    rows.append(row)
    return rows


# What OCR makes of the letter O.
_ROUND = {"0", "o", "oO", "Oo", "OQ", "Q", "@"}


def _fit(text: str, shape: str) -> str:
    """Like `_repair`, and also drops one character that OCR saw twice ("U006" for "U06")."""
    fixed = _repair(text, shape)
    if re.fullmatch(shape, fixed):
        return fixed
    rounds = _LOOKALIKES[0]
    shorter = {
        text[:i] + text[i + 1 :]
        for i in range(1, len(text))
        if text[i] in rounds and text[i - 1] in rounds
    }
    # A result that needs nothing else changed is preferred to one that does.
    for candidates in (shorter, {_repair(t, shape) for t in shorter}):
        fits = {t for t in candidates if re.fullmatch(shape, t)}
        if len(fits) == 1:
            return next(iter(fits))
    return text


def _cell(rule: RowRule, name: str, text: str) -> str | None:
    """A cell's text as the value of a field, or None when it cannot be one."""
    text = " ".join(text.split())
    if name == "grade":
        text = "O" if text in _ROUND else text.replace("At", "A+")
        return text if text in rule.grades else None
    if name == "name":
        # "II" is printed with a gap that reads as two letters.
        text = re.sub(r"\bI I\b", "II", text.strip(" |.,;:"))
    elif shape := rule.repair.get(name):
        text = text.strip(" |.,;:")
        text = _fit(_join_split_l(text.upper()) if name == "code" else text, shape)
    elif not re.fullmatch(r"\d{1,3}(?:\.\d+)?", text):
        return None
    return text or None


def _number(text: str) -> Decimal | None:
    text = text.strip(" |.,;:'\"")
    return Decimal(text) if re.fullmatch(r"\d{1,3}(?:\.\d+)?", text) else None


def _join_split_l(text: str) -> str:
    """A faint "L" in a code is often read as "1."."""
    return text.replace("1.", "L")


def _within(short: str, long: str) -> bool:
    """Whether `long` is `short` with nothing but extra characters."""
    rest = iter(long)
    return all(character in rest for character in short)


def _grid_rows(
    rule: RowRule, kind: str, pages: list[Page]
) -> tuple[list[dict[str, Found]], list[str], list[Decimal]]:
    """Course rows from the cells, and what a person should check about them.

    A row whose numbers agree with each other is kept even when its code looks wrong: a row
    that is shown and flagged can be corrected, one that is dropped goes unnoticed.
    """
    rows, doubts = [], []
    totals: list[Decimal] = []
    shape = rule.repair["code"] if "code" in rule.repair else ""
    for page in pages:
        for number, cells in enumerate(page.grid):
            if len(cells) != rule.grid_columns:
                continue
            source = Line(page.number, " ".join(cells), 100.0)
            columns_of = rule.grid.get("credits")
            credit_only = False
            if rule.credit_only and isinstance(columns_of, int):
                credit_only = rule.credit_only in cells[columns_of]
                if credit_only:
                    cells = list(cells)
                    cells[columns_of] = cells[columns_of].replace(rule.credit_only, "").strip()
            if isinstance(columns_of, int) and re.search(r"\btotal\b", " ".join(cells[:2]), re.I):
                if (total := _number(cells[columns_of])) is not None:
                    totals.append(total)
                continue
            row = {}
            for name, columns in rule.grid.items():
                for column in [columns] if isinstance(columns, int) else columns:
                    if text := _cell(rule, name, cells[column]):
                        row[name] = _found(text, ROW_FIELDS[kind][name], source)
                        break
            if credit_only:
                row.pop("grade_points", None)
                row["grade"] = _found("Credit", ROW_FIELDS[kind]["grade"], source)
            product = (
                _number(cells[rule.product_column]) if rule.product_column is not None else None
            )
            credits, points = row.get("credits"), row.get("grade_points")
            agrees = bool(
                product is not None and credits and points
                and credits.value * points.value == product
            )
            code = row["code"].text if "code" in row else ""
            fits = bool(re.fullmatch(shape, code))
            again = page.grid_again[number] if number < len(page.grid_again) else ""
            other = _cell(rule, "code", again) if code and again else ""
            # The second reading stands in for a first one that only picked up a stray mark.
            if not fits and re.fullmatch(shape, other) and _within(other, code):
                code, fits = other, True
                row["code"] = _found(code, ROW_FIELDS[kind]["code"], source)
            if "name" not in row or not (fits or agrees):
                continue
            wrong = [
                f"{label} not read"
                for field_name, label in (
                    ("code", "code"), ("credits", "credits"), ("grade", "grade"),
                    ("grade_points", "grade points"),
                )
                if field_name in rule.grid and field_name not in row
                and not (credit_only and field_name == "grade_points")
            ]
            if code and not fits:
                wrong.append("code looks wrong")
            elif other and not _within(code, other):
                wrong.append("code read two different ways")
            if rule.product_column is not None and credits and points and not agrees:
                wrong.append("credits, points and their product disagree")
            if wrong:
                doubts.append(f"{row['name'].text} ({', '.join(wrong)})")
            rows.append(row)
    return rows, doubts, totals


def _check_rows(template: Template, result: Extraction, lines: list[Line]) -> None:
    for row in result.rows:
        marks, maximum = row.get("marks"), row.get("maximum")
        if maximum is None and template.maximum is not None and marks is not None:
            maximum = row["maximum"] = Found(
                template.maximum, str(template.maximum), marks.page, marks.confidence
            )
        if marks and maximum and marks.value is not None and maximum.value is not None:
            if marks.value > maximum.value:
                row["marks"] = Found(
                    marks.value,
                    marks.text,
                    marks.page,
                    marks.confidence,
                    "Marks are above the maximum.",
                )
    for key, column in (("marks", "marks"), ("credits", "credits")):
        pattern = getattr(template.totals, key)
        if not pattern or not (hit := _first(pattern, lines)):
            continue
        printed = _found(_group(hit[0]), "number", hit[1])
        if printed.value is None:
            continue
        total = sum(
            (r[column].value for r in result.rows if column in r and r[column].value is not None),
            Decimal(0),
        )
        if total != printed.value:
            result.problems.append(
                f"The {key} in the rows add up to {total}, but the document prints "
                f"{printed.value}. Check for a missing or misread row."
            )


def _check_total(
    template: Template, result: Extraction, lines: list[Line], totals: list[Decimal]
) -> None:
    """Against the total in the table; without any total, a missing row would go unnoticed."""
    if not template.totals.credits or _first(template.totals.credits, lines):
        return
    if not totals:
        result.problems.append(
            "The printed total of credits could not be read. Count the rows against the paper."
        )
        return
    total = sum((r["credits"].value for r in result.rows if "credits" in r), Decimal(0))
    if total != totals[0]:
        result.problems.append(
            f"The credits in the rows add up to {total}, but the document prints {totals[0]}. "
            "Check for a missing or misread row."
        )


def _check_sections(template: Template, result: Extraction, lines: list[Line]) -> None:
    pattern = template.totals.sections
    if not pattern or not result.sections or not (hit := _first(pattern, lines)):
        return
    try:
        printed = Decimal(_group(hit[0]))
        total = sum((Decimal(found.text) for _, found in result.sections), Decimal(0))
    except InvalidOperation:
        return
    if total != printed:
        result.problems.append(
            f"The section scores add up to {total}, but the report prints {printed}. "
            "Check for a misread score."
        )


def extract(template: Template, lines: list[Line], pages: list[Page]) -> Extraction:
    result = Extraction()
    for rule in template.fields:
        # Several rules may stand for one field (one per layout); the first that hits wins.
        if rule.field in result.fields:
            continue
        if hit := _first(rule.pattern, lines):
            kind = FIELDS[template.kind][rule.field]
            result.fields[rule.field] = _found(_group(hit[0]), kind, hit[1], rule.date_format)
    if template.rows:
        if template.rows.table:
            result.rows = _table_rows(template.rows, template.kind, pages)
        if not result.rows and template.rows.pattern:
            result.rows = _line_rows(template.rows, template.kind, lines)
        if template.rows.grid:
            cells, doubts, totals = _grid_rows(template.rows, template.kind, pages)
            # The cell by cell reading, unless it found fewer rows.
            if cells and len(cells) >= len(result.rows):
                result.rows = cells
                if doubts:
                    result.problems.append(f"Check these rows: {'; '.join(doubts)}.")
                _check_total(template, result, lines, totals)
            elif result.rows and any(page.grid for page in pages):
                result.problems.append(
                    "The table could not be read cell by cell. Check every row."
                )
        _check_rows(template, result, lines)
    for rule in template.sections:
        if any(name == rule.name for name, _ in result.sections):
            continue
        if hit := _first(rule.pattern, lines):
            text = _group(hit[0])
            if rule.repair:
                text = _repair(text, rule.repair)
            result.sections.append((rule.name, _found(text, "text", hit[1])))
    _check_sections(template, result, lines)
    return result
