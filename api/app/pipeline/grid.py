"""Reading a ruled table on a scanned page cell by cell.

Read as a whole page, the single digits in narrow columns get lost among the borders and the
background print. The ruled lines say where each value is, so each cell is cut out and read.
"""

import re
from collections.abc import Callable

import numpy as np
from PIL import Image

from .prepare import _black_and_white, _even_paper, _long_runs, _sharpness, _stretch

# Sizes are for a page about 2800 pixels tall, and scale with the image.
_REFERENCE_SIDE = 2800
_RULE_LENGTH = 300
_ROW_HEIGHT = (30, 250)
# A horizontal rule crosses this share of the page; a vertical one this share of its row.
_ACROSS, _DOWN = 0.4, 0.7
_MIN_COLUMNS, _MIN_ROWS = 3, 3
# Columns narrower than this share of the page hold a number or a grade.
_NARROW = 0.15
# Only ink this dark counts when a single character is read, so that printed paper drops out.
# The second, lighter cut is for thin print that gave nothing at the first.
_SOLID = (90, 130)
_MARGIN = 24
# Where two column edges count as the same one.
_SAME_EDGE = 12
# A tilt too small for the page straightening still breaks a thin rule across the table.
_MAX_LEAN, _LEAN_STEP = 0.6, 0.05
# Ink in runs this long is ruled lines and large print, which show the lean best.
_LEAN_RUN = 80

# Words as read from an image in a page segmentation mode.
Reader = Callable[[Image.Image, int], list]


def _even(gray: np.ndarray) -> np.ndarray:
    """Contrast stretched and the paper evened out."""
    low, high = np.percentile(gray, (2, 98))
    # Next to no spread means clean paper with little ink on it; stretching would blacken it.
    return _even_paper(_stretch(gray) if high - low >= 32 else gray)


def _centres(mask: np.ndarray) -> list[int]:
    groups: list[list[int]] = []
    for index in np.flatnonzero(mask):
        if groups and index - groups[-1][-1] <= 4:
            groups[-1].append(int(index))
        else:
            groups.append([int(index)])
    return [sum(g) // len(g) for g in groups]


def _level(gray: np.ndarray) -> np.ndarray:
    """The page turned by the small angle that makes its ruled lines level."""
    scale = max(gray.shape) / _REFERENCE_SIDE
    ink = _black_and_white(_even(gray), scale) == 0
    runs = Image.fromarray((_long_runs(ink, int(_LEAN_RUN * scale)) * 255).astype(np.uint8))
    steps = int(_MAX_LEAN / _LEAN_STEP)
    angle = max(
        (step * _LEAN_STEP for step in range(-steps, steps + 1)),
        key=lambda a: (_sharpness(runs, a), -abs(a)),
    )
    if not angle:
        return gray
    turned = Image.fromarray(gray).rotate(angle, resample=Image.Resampling.BICUBIC, fillcolor=255)
    return np.asarray(turned)


def find_table(gray: np.ndarray) -> tuple[list[int], list[tuple[int, int]]]:
    """The column edges, and the top and bottom of each row, of the largest ruled table."""
    scale = max(gray.shape) / _REFERENCE_SIDE
    ink = _black_and_white(_even(gray), scale) == 0
    across = _long_runs(ink, int(_RULE_LENGTH * scale))
    rules = _centres(across.sum(axis=1) > _ACROSS * gray.shape[1])

    # Rows with the same column edges belong together, even when a faint rule or a heading
    # comes between them.
    tables: list[tuple[list[int], list[tuple[int, int]]]] = []
    seen: list[tuple[int, int, list[int]]] = []
    for top, bottom in zip(rules, rules[1:]):
        if not _ROW_HEIGHT[0] * scale <= bottom - top <= _ROW_HEIGHT[1] * scale:
            continue
        # The row is as wide as the wider of its two rules: one of them may have faded.
        ruled = np.flatnonzero(
            across[max(top - 2, 0) : top + 3].any(axis=0)
            | across[max(bottom - 2, 0) : bottom + 3].any(axis=0)
        )
        upright = _centres(ink[top + 4 : bottom - 3].mean(axis=0) > _DOWN)
        near = _SAME_EDGE * scale
        seen.append((top, bottom, upright))
        for columns, rows in tables:
            # A row of a table already found, even when both its rules have partly faded.
            inside = [x for x in upright if columns[0] - near <= x <= columns[-1] + near]
            if len(inside) == len(columns) and all(
                abs(a - b) <= near for a, b in zip(inside, columns)
            ):
                rows.append((top, bottom))
                break
        else:
            edges = [x for x in upright if ruled[0] - 10 <= x <= ruled[-1] + 10]
            if len(edges) > _MIN_COLUMNS:
                tables.append((edges, [(top, bottom)]))
    columns, rows = max(tables, key=lambda table: len(table[1]), default=([], []))
    if len(rows) < _MIN_ROWS:
        return [], []
    # Rows right under the table with some columns merged: its total.
    near = _SAME_EDGE * scale
    for top, bottom, upright in seen:
        if top != rows[-1][1]:
            continue
        inside = [x for x in upright if columns[0] - near <= x <= columns[-1] + near]
        if (
            len(inside) > _MIN_COLUMNS
            and abs(inside[0] - columns[0]) <= near
            and abs(inside[-1] - columns[-1]) <= near
            and all(any(abs(x - c) <= near for c in columns) for x in inside)
        ):
            rows.append((top, bottom))
    return columns, rows


def _framed(cell: np.ndarray, dark: np.ndarray) -> Image.Image | None:
    """The part of a cell that holds ink, with white around it. None for an empty cell."""
    ys, xs = np.nonzero(dark)
    if len(ys) < 15:
        return None
    part = cell[max(ys.min() - 6, 0) : ys.max() + 7, max(xs.min() - 6, 0) : xs.max() + 7]
    return Image.fromarray(np.pad(part, _MARGIN, constant_values=255))


def _sheet(cells: list[Image.Image]) -> tuple[Image.Image, list[tuple[int, int]]]:
    sheet = Image.new("L", (max(c.width for c in cells), sum(c.height for c in cells)), 255)
    slots, y = [], 0
    for cell in cells:
        sheet.paste(cell, (0, y))
        slots.append((y, y + cell.height))
        y += cell.height
    return sheet, slots


def _read_together(cells: list[Image.Image], read: Reader) -> list[str]:
    """One text for each cell."""
    sheet, slots = _sheet(cells)
    words = read(sheet, 6)
    return [
        " ".join(w.text for w in words if top <= (w.top + w.bottom) / 2 * sheet.height < bottom)
        for top, bottom in slots
    ]


def read_table(image: Image.Image, read: Reader) -> tuple[list[list[str]], list[str]]:
    """The text of each cell of the page's largest ruled table, and a second reading of its
    first column to compare with. Both empty when the page has no such table."""
    gray = _level(np.asarray(image.convert("RGB")).max(axis=2))
    columns, rows = find_table(gray)
    if not rows:
        return [], []
    texts = [[""] * (len(columns) - 1) for _ in rows]
    cells: list[tuple[int, int, Image.Image]] = []
    for r, (top, bottom) in enumerate(rows):
        for c, (left, right) in enumerate(zip(columns, columns[1:])):
            inner = gray[top + 6 : bottom - 5, left + 7 : right - 6]
            if inner.size == 0:
                continue
            even = _even(inner)
            if (framed := _framed(even, even < 150)) is not None:
                cells.append((r, c, framed))
    if not cells:
        return [], []
    # All the cells are read in one go: starting Tesseract is slow.
    for (r, c, _), text in zip(cells, _read_together([cell for _, _, cell in cells], read)):
        texts[r][c] = text

    # The first column holds codes, which nothing else can check: read it again, smaller.
    again = [""] * len(rows)
    first = [(r, cell) for r, c, cell in cells if c == 0]
    if first:
        smaller = [
            cell.resize((cell.width * 4 // 5, cell.height * 4 // 5), Image.Resampling.LANCZOS)
            for _, cell in first
        ]
        for (r, _), text in zip(first, _read_together(smaller, read)):
            again[r] = text

    # A lone character in a narrow column is often misread on the sheet; read those again alone.
    for r, c, _ in cells:
        left, right = columns[c], columns[c + 1]
        if right - left > _NARROW * gray.shape[1] or re.fullmatch(r"\d+", texts[r][c]):
            continue
        top, bottom = rows[r]
        inner = gray[top + 8 : bottom - 7, left + 9 : right - 8]
        texts[r][c] = ""
        for cut in _SOLID:
            solid = np.where(inner < cut, 0, 255).astype(np.uint8)
            if (framed := _framed(solid, inner < cut)) is None:
                continue
            big = framed.resize(
                (framed.width * 3 // 2, framed.height * 3 // 2), Image.Resampling.LANCZOS
            )
            if text := " ".join(w.text for w in read(big, 10)):
                texts[r][c] = text
                break
    return texts, again
