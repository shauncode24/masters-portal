"""The tables and paragraphs of a few PDF pages, for showing a syllabus section as it was printed.

Plain geometry only: ruled tables keep their columns, everything outside them is running text.
"""

import re
from io import BytesIO

import pdfplumber

from .tidy import BOOK_TABLE, books_heading, running, without_books

# Column edges closer than this, in points, are one edge: word processors draw slivers.
_SAME_EDGE = 8
_MAX_PAGES = 12
# Outlines this close belong to one table that runs over two pages.
_SAME_OUTLINE = 30
# A line that starts something new, so it is not the rest of the line above.
_STARTS = re.compile(r"^(?:CO\s?\d+\b|#|[•▪●]|\d+[.)]\s)")
# The second line of a column heading, printed as a row of its own.
_HEADING_TAILS = {"No", "No.", "Hrs", "Hrs."}


def _paragraphs(text: str) -> list[str]:
    """Wrapped lines joined up again."""
    found: list[str] = []
    for line in (raw.strip() for raw in text.split("\n")):
        if not line:
            continue
        if found and not _STARTS.match(line) and not found[-1].endswith(":"):
            found[-1] += " " + line
        else:
            found.append(line)
    return found


def _note(text: str) -> dict | None:
    """A one-cell table: usually a heading ("Course Objectives:") and its text."""
    first, _, rest = text.partition("\n")
    heading, colon, after = first.partition(":")
    if colon and len(heading) <= 60:
        return {"kind": "text", "heading": heading.strip(), "lines": _paragraphs(f"{after}\n{rest}")}
    lines = _paragraphs(text)
    return {"kind": "text", "heading": "", "lines": lines} if lines else None


def _edges(values: list[float]) -> list[list[float]]:
    """The x positions gathered into column edges: each close to its neighbour is one edge.

    Compared with the last one taken, not the first: a heading's cells sit a few points inside
    the cells below, which leaves a run of near edges on both sides of one line.
    """
    edges: list[list[float]] = []
    for value in sorted(values):
        if edges and value - edges[-1][-1] <= _SAME_EDGE:
            edges[-1].append(value)
        else:
            edges.append([value])
    return edges


def _grid(rows: list[list[tuple[float, float, str]]]) -> list[list[dict]]:
    """Cells given as (left, right, text) laid out on shared columns, gaps filled with blanks."""
    edges = _edges([x for row in rows for left, right, _ in row for x in (left, right)])
    at_edge = {x: i for i, edge in enumerate(edges) for x in edge}
    column = at_edge.__getitem__

    placed = [
        [(column(left), column(right), text) for left, right, text in sorted(row)] for row in rows
    ]
    # Only columns that some cell starts in are kept; the rest are spacing.
    used = sorted({start for row in placed for start, _, _ in row})
    result = []
    for row in placed:
        cells, at = [], 0
        for start, end, text in row:
            first = max(used.index(start), at)
            span = max(sum(start <= c < end for c in used), 1)
            if first > at:
                cells.append({"text": "", "span": first - at})
            cells.append({"text": text, "span": span})
            at = first + span
        if at < len(used):
            cells.append({"text": "", "span": len(used) - at})
        result.append(cells)
    return result


def _join_heading(rows: list[list[tuple]]) -> list[list[tuple]]:
    """"Module" over "No." becomes one heading cell, "Module No."."""
    if len(rows) < 2 or not all(cell[2] in _HEADING_TAILS for cell in rows[1]):
        return rows
    head = list(rows[0])
    for left, _, text in rows[1]:
        for i, cell in enumerate(head):
            if abs(cell[0] - left) < _SAME_EDGE:
                head[i] = (cell[0], cell[1], f"{cell[2]} {text}")
    return [head, *rows[2:]]


def _table_rows(table) -> list[list[tuple[float, float, str]]]:
    rows = []
    for row, texts in zip(table.rows, table.extract()):
        # The running header can fall inside a table's outline.
        texts = [
            "\n".join(line for line in text.split("\n") if not running(line)) if text else text
            for text in texts
        ]
        cells = [
            (box[0], box[2], " ".join(_paragraphs(text)) if "\n" in text else text.strip(), text)
            for box, text in zip(row.cells, texts)
            if box and text and text.strip()
        ]
        if cells:
            rows.append(cells)
    return rows


def _inside(box: tuple, outer: tuple) -> bool:
    return (
        box[0] >= outer[0] - 1 and box[1] >= outer[1] - 1
        and box[2] <= outer[2] + 1 and box[3] <= outer[3] + 1
    )


def _continue(rows: list[list[tuple]], more: list[list[tuple]]) -> None:
    """Add the next page's part of a table: without a repeated heading, a split cell rejoined."""
    if [c[2] for c in more[0]] == [c[2] for c in rows[0]]:
        more = more[1:]
    if more and len(more[0]) == 1:
        left, _, text = more[0][0]
        for i, cell in enumerate(rows[-1]):
            if abs(cell[0] - left) < _SAME_EDGE:
                rows[-1][i] = (cell[0], cell[1], f"{cell[2]} {text}")
                more = more[1:]
                break
    rows += more


def _drop_books(found: list[dict]) -> list[dict]:
    kept = []
    for block in found:
        if block["kind"] == "table":
            if not any(BOOK_TABLE.search(cell["text"]) for cell in block["rows"][0]):
                kept.append(block)
        elif not books_heading(block["heading"] or ""):
            lines = without_books(block["lines"])
            if lines or (block["heading"] and not block["lines"]):
                kept.append({**block, "lines": lines})
    return kept


def blocks(data: bytes, first: int, last: int, code: str | None) -> list[dict]:
    """What is printed for one course on pages `first` to `last`, in reading order.

    Reads from the "Course Code" table that names `code` to the next course's. Gives nothing
    when the pages have no such table, so the caller can show the plain text instead.
    """
    started = False
    found: list[dict] = []
    # The open table: its rows, outer edges and the page it last continued on.
    pending: dict | None = None

    def flush() -> None:
        nonlocal pending
        if pending:
            found.append({"kind": "table", "rows": _grid(pending["rows"])})
        pending = None

    def add_text(lines: list[str]) -> None:
        if lines:
            flush()
            found.append({"kind": "text", "heading": "", "lines": lines})

    with pdfplumber.open(BytesIO(data)) as document:
        for number, page in enumerate(document.pages[first - 1 : min(last, first - 1 + _MAX_PAGES)], first):
            every = page.find_tables()
            # A box drawn inside a cell of another table is part of that table.
            tables = sorted(
                (t for t in every if not any(o is not t and _inside(t.bbox, o.bbox) for o in every)),
                key=lambda t: t.bbox[1],
            )
            top = 0.0
            for table in [*tables, None]:
                bottom = table.bbox[1] if table else page.height
                if bottom - top > 1:
                    between = page.crop((0, top, page.width, bottom)).extract_text() or ""
                    # Books go before lines are joined, or a heading hides inside a paragraph.
                    add_text(_paragraphs("\n".join(without_books(
                        [line for line in between.split("\n") if not running(line)]
                    ))))
                if table is None:
                    break
                top = max(top, table.bbox[3])
                rows = _table_rows(table)
                if any(cell[2] == "Course Code" for row in rows for cell in row):
                    if not any(cell[2] == code for row in rows for cell in row):
                        if started:
                            flush()
                            return found
                        continue
                    # Whatever came before belongs to the course before.
                    started = True
                    found.clear()
                    pending = None
                    rows = [
                        row for row in rows
                        if not any(cell[2] in (code, "Course Code") for cell in row)
                    ]
                left, right = table.bbox[0], table.bbox[2]
                # A table that runs on from the page before: nothing but the header between them.
                if (
                    pending and rows and pending["page"] == number - 1 and len(table.columns) > 1
                    and abs(pending["left"] - left) < _SAME_OUTLINE
                    and abs(pending["right"] - right) < _SAME_OUTLINE
                    and not any(BOOK_TABLE.search(cell[2]) for cell in rows[0])
                ):
                    _continue(pending["rows"], [[c[:3] for c in row] for row in rows])
                    pending["page"] = number
                    continue
                if len(table.columns) == 1 or all(len(row) == 1 for row in rows):
                    flush()
                    found.extend(note for row in rows for cell in row if (note := _note(cell[3])))
                    continue
                if not rows:
                    continue
                flush()
                pending = {
                    "rows": _join_heading([[c[:3] for c in row] for row in rows]),
                    "left": left, "right": right, "page": number,
                }
    flush()
    return _drop_books(found) if started else []
