"""Getting words and their positions out of a page: the text layer, or else OCR."""

import re
import statistics
import subprocess
from dataclasses import dataclass, field, replace
from io import BytesIO

import pdfplumber
from PIL import Image, ImageOps

from .boxes import CUTS, ENLARGE, PADDING, find_boxes, ink, interior, lightest
from .files import PDF, render_page
from .grid import read_table
from .prepare import cleaned, dark_ink, straightened

# Fewer words than this and a PDF page is treated as a scan.
_MIN_TEXT_WORDS = 5
_OCR_SIDE = 2800
_OCR_TIMEOUT = 120
# A reading whose words average below this confidence is read a second way and compared.
_GOOD_ENOUGH = 90
# Words below this add nothing when readings of a row are compared.
_SURE = 60
# Tesseract's page segmentation mode for text scattered over a page.
_SPARSE = 11
# Pictures inside a text PDF are read too, because charts and gauges are often pictures with
# the numbers drawn into them. Smaller than this, in points, a picture is an icon or a rule.
_MIN_PICTURE = (20, 10)
_MAX_PICTURE_SHARE = 0.5
_MAX_PICTURES = 8
_PICTURE_PADDING = 20
# Photos, stamps and bar codes also yield stray "words"; only confident ones are kept.
_PICTURE_CONFIDENCE = 75
# Shaded boxes are read on their own only on pages at least this many pixels across, and a
# word counts only when it is this sure. A box already read this well is left as it is.
_BOX_MIN_PAGE = 800
_BOX_CONFIDENCE = 60
# Plain words and numbers only: no brackets or stray marks.
_PICTURE_WORD = re.compile(r"[A-Za-z0-9][A-Za-z0-9.,%/:+-]*")
# Table borders and stamps come out as these; they are never part of a value.
_NOISE = frozenset("|_=~[]{}\\")


@dataclass(frozen=True)
class Word:
    text: str
    # Fractions of the page, from the top left.
    x0: float
    top: float
    x1: float
    bottom: float
    confidence: float = 100.0


@dataclass(frozen=True)
class Line:
    page: int
    text: str
    confidence: float


@dataclass
class Page:
    number: int
    words: list[Word] = field(default_factory=list)
    # Rows of cells, from ruled tables in a text PDF.
    tables: list[list[list[str]]] = field(default_factory=list)
    # The cells of a ruled table on a scanned page, row by row.
    grid: list[list[str]] = field(default_factory=list)
    # A second reading of the grid's first column.
    grid_again: list[str] = field(default_factory=list)


def _middle(word: Word) -> float:
    return (word.top + word.bottom) / 2


def _centre(row: list[Word]) -> float:
    return sum(_middle(w) for w in row) / len(row)


def _height(row: list[Word]) -> float:
    # The median, so that a stray mark taller than the text does not stretch the row.
    return statistics.median(w.bottom - w.top for w in row)


def _rows(words: list[Word]) -> list[list[Word]]:
    """Words that sit on the same row, each row left to right."""
    rows: list[list[Word]] = []
    for word in sorted(words, key=_middle):
        if rows and abs(_middle(word) - _centre(rows[-1])) < 0.6 * _height(rows[-1]):
            rows[-1].append(word)
        else:
            rows.append([word])
    for row in rows:
        row.sort(key=lambda w: w.x0)
    return rows


def lines(pages: list[Page]) -> list[Line]:
    """Words that sit on the same row, joined left to right."""
    return [
        Line(
            page.number,
            " ".join(w.text for w in row),
            sum(w.confidence for w in row) / len(row),
        )
        for page in pages
        for row in _rows(page.words)
    ]


def _tesseract(image: Image.Image, command: str, mode: int) -> str:
    buffer = BytesIO()
    image.convert("L").save(buffer, "PNG")
    result = subprocess.run(
        [command, "stdin", "stdout", "-l", "eng", "--psm", str(mode), "tsv"],
        input=buffer.getvalue(),
        capture_output=True,
        timeout=_OCR_TIMEOUT,
        check=True,
    )
    try:
        return result.stdout.decode("utf-8")
    except UnicodeDecodeError:
        # Tesseract on Windows writes the system code page rather than UTF-8.
        return result.stdout.decode("cp1252", errors="replace")


def _read(image: Image.Image, command: str, mode: int) -> list[Word]:
    width, height = image.size
    words = []
    for row in _tesseract(image, command, mode).splitlines()[1:]:
        cells = row.split("\t")
        # Level 5 is a word; the columns are fixed by tesseract's TSV format.
        if len(cells) != 12 or cells[0] != "5":
            continue
        text = cells[11].strip()
        if not text or all(c in _NOISE or c == "\ufffd" for c in text):
            continue
        left, top, w, h = (int(c) for c in cells[6:10])
        words.append(
            Word(
                text,
                left / width,
                top / height,
                (left + w) / width,
                (top + h) / height,
                max(float(cells[10]), 0),
            )
        )
    return words


def _average(words: list[Word]) -> float:
    return sum(w.confidence for w in words) / len(words) if words else 0.0


def _strength(row: list[Word]) -> float:
    """How much of a row was read, and how surely."""
    return sum(w.confidence for w in row if w.confidence >= _SURE)


def _best_rows(readings: list[list[Word]]) -> list[Word]:
    """For each row of the page, the reading that got most of it, most surely.

    A tinted or ruled page can be read well in one place by one method and well in another by
    another, so rows are compared across readings, not whole pages.
    """
    found = sorted(
        ((_centre(row), _height(row), number, row)
         for number, words in enumerate(readings) for row in _rows(words)),
        key=lambda item: item[0],
    )
    groups: list[list] = []
    for item in found:
        group = groups[-1] if groups else None
        if (
            group
            and abs(item[0] - group[0][0]) < 0.6 * group[0][1]
            and all(other[2] != item[2] for other in group)
        ):
            group.append(item)
        else:
            groups.append([item])
    words = []
    for group in groups:
        _, _, _, row = max(group, key=lambda item: _strength(item[3]))
        # Put the row on one band, so that it stays one row when the page is read as lines.
        middle, half = _centre(row), _height(row) / 2
        words.extend(replace(w, top=middle - half, bottom=middle + half) for w in row)
    return words


def _box_word(text: str) -> bool:
    """Something a form field holds: a number or score such as 4.0 or B1, or a real word.
    One letter, or two letters, is what a photo or a stamp gives."""
    return bool(_PICTURE_WORD.fullmatch(text)) and (
        len(text) >= 3 or (len(text) == 2 and any(c.isdigit() for c in text))
    )


def _sheet(pictures: list[Image.Image]) -> tuple[Image.Image, list[tuple[int, int]]]:
    """Pictures one above another on a white sheet, and where each one sits (top, bottom)."""
    sheet = Image.new("L", (max(p.width for p in pictures), sum(p.height for p in pictures)), 255)
    slots, y = [], 0
    for picture in pictures:
        sheet.paste(picture, (0, y))
        slots.append((y, y + picture.height))
        y += picture.height
    return sheet, slots


def _read_boxes(image: Image.Image, command: str, words: list[Word]) -> list[Word]:
    """Read each shaded box on its own, and use that where the page-wide reading was poor.

    All the boxes go on one sheet and are read together: starting Tesseract is slow, and a
    page can have a dozen boxes.
    """
    if min(image.size) < _BOX_MIN_PAGE:
        return words
    width, height = image.size
    result = list(words)

    def in_box(box, word: Word) -> bool:
        x, y = (word.x0 + word.x1) / 2 * width, (word.top + word.bottom) / 2 * height
        return box[0] <= x <= box[2] and box[1] <= y <= box[3]

    grey = lightest(image)
    waiting = []
    for box in find_boxes(image):
        current = [w for w in result if in_box(box, w)]
        if current and _average(current) >= _BOX_CONFIDENCE:
            continue
        if (found := interior(grey, box)) is not None:
            waiting.append((box, *found))
    for cut in CUTS:
        pictures = [(item, ink(item[1], item[3], cut)) for item in waiting]
        pictures = [(item, picture) for item, picture in pictures if picture is not None]
        if not pictures:
            continue
        sheet, slots = _sheet([picture for _, picture in pictures])
        read = [
            w for w in _read(sheet, command, _SPARSE)
            if w.confidence >= _BOX_CONFIDENCE and _box_word(w.text)
        ]
        for (item, _), (top, bottom) in zip(pictures, slots):
            box, _, (origin_x, origin_y), _ = item
            mine = [w for w in read if top <= (w.top + w.bottom) / 2 * sheet.height < bottom]
            if not mine:
                continue

            def place(fraction: float, size: int, start: int, origin: int, whole: int) -> float:
                return ((fraction * size - start - PADDING) / ENLARGE + origin) / whole

            placed = [
                replace(
                    w,
                    x0=place(w.x0, sheet.width, 0, origin_x, width),
                    x1=place(w.x1, sheet.width, 0, origin_x, width),
                    top=place(w.top, sheet.height, top, origin_y, height),
                    bottom=place(w.bottom, sheet.height, top, origin_y, height),
                )
                for w in mine
            ]
            result = [w for w in result if not in_box(box, w)] + placed
            waiting = [other for other in waiting if other[0] != box]
    return result


def ocr_words(image: Image.Image, command: str, mode: int = 6) -> list[Word]:
    # Photos are rarely level, and a tilted row cannot be told from several rows.
    image = straightened(image)
    words = _read(image, command, mode)
    if _average(words) >= _GOOD_ENOUGH:
        return words
    # Tinted paper, patterns or ruled tables: read a cleaned copy and keep the better rows.
    # Sparse mode finds rows that the page layout step drops, such as a totals line.
    tidy = cleaned(image)
    rows = _best_rows([words, _read(tidy, command, mode), _read(tidy, command, _SPARSE)])
    return _read_boxes(image, command, rows)


def _text_layer(page, number: int) -> Page:
    words = [
        Word(
            text,
            w["x0"] / page.width,
            w["top"] / page.height,
            w["x1"] / page.width,
            w["bottom"] / page.height,
        )
        # Some generators end a word with a line break; it is not part of the word.
        for w in page.extract_words()
        if (text := w["text"].strip())
    ]
    tables = [
        [[(cell or "").replace("\n", " ").strip() for cell in row] for row in table]
        for table in page.extract_tables()
    ]
    return Page(number, words, tables)


def _inside(word: Word, others: list[Word]) -> bool:
    x, y = (word.x0 + word.x1) / 2, (word.top + word.bottom) / 2
    return any(o.x0 <= x <= o.x1 and o.top <= y <= o.bottom for o in others)


def _picture_words(
    page, data: bytes, number: int, tesseract: str, text: list[Word]
) -> list[Word]:
    """Words drawn inside the pictures of a text page, which its text layer does not have."""
    boxes = []
    for picture in page.images:
        width, height = picture["x1"] - picture["x0"], picture["bottom"] - picture["top"]
        share = width * height / (page.width * page.height)
        if width < _MIN_PICTURE[0] or height < _MIN_PICTURE[1] or share > _MAX_PICTURE_SHARE:
            continue
        boxes.append((
            share,
            max(picture["x0"] / page.width, 0.0), max(picture["top"] / page.height, 0.0),
            min(picture["x1"] / page.width, 1.0), min(picture["bottom"] / page.height, 1.0),
        ))
    if not boxes:
        return []
    rendered = render_page(data, PDF, number, _OCR_SIDE)
    found: list[Word] = []
    for _, x0, y0, x1, y1 in sorted(boxes, reverse=True)[:_MAX_PICTURES]:
        left, top = int(x0 * rendered.width), int(y0 * rendered.height)
        right, bottom = int(x1 * rendered.width), int(y1 * rendered.height)
        if right - left < 4 or bottom - top < 4:
            continue
        crop = ImageOps.expand(
            rendered.crop((left, top, right, bottom)), _PICTURE_PADDING, fill=(255, 255, 255)
        )
        readings = [ocr_words(crop, tesseract), _read(dark_ink(crop), tesseract, 6)]
        for word in _best_rows(readings):
            if word.confidence < _PICTURE_CONFIDENCE or not _PICTURE_WORD.fullmatch(word.text):
                continue
            if not (word.text.isdigit() or sum(c.isalpha() for c in word.text) >= 3):
                continue
            # From fractions of the padded crop to fractions of the page.
            def across(fraction: float, size: int, start: int, whole: int) -> float:
                return (fraction * (size + 2 * _PICTURE_PADDING) - _PICTURE_PADDING + start) / whole

            placed = replace(
                word,
                x0=across(word.x0, right - left, left, rendered.width),
                x1=across(word.x1, right - left, left, rendered.width),
                top=across(word.top, bottom - top, top, rendered.height),
                bottom=across(word.bottom, bottom - top, top, rendered.height),
            )
            if not _inside(placed, text) and not _inside(placed, found):
                found.append(placed)
    return found


def read_pages(
    data: bytes, mime: str, page_total: int, tesseract: str, first: int = 1,
    pictures: bool = True,
) -> list[Page]:
    """`page_total` pages from page `first` on.

    `pictures` also reads words drawn inside the pictures of a text page, and the ruled tables
    of scanned ones cell by cell. It is slow, so long documents that are wanted only for their
    text turn it off.
    """
    def scan(number: int) -> Page:
        image = render_page(data, mime, number, _OCR_SIDE)
        page = Page(number, ocr_words(image, tesseract))
        if pictures:
            flat = straightened(image)
            # A small photo is enlarged: the digits are otherwise too few pixels to tell apart.
            if (enlarge := _OCR_SIDE / max(flat.size)) > 1.02:
                flat = flat.resize(
                    (int(flat.width * enlarge), int(flat.height * enlarge)),
                    Image.Resampling.LANCZOS,
                )
            page.grid, page.grid_again = read_table(
                flat, lambda cell, mode: _read(cell, tesseract, mode)
            )
        return page

    if mime != PDF:
        return [scan(1)]
    pages = []
    with pdfplumber.open(BytesIO(data)) as document:
        for number, page in enumerate(document.pages[first - 1 : first - 1 + page_total], start=first):
            read = _text_layer(page, number)
            if len(read.words) < _MIN_TEXT_WORDS:
                pages.append(scan(number))
                continue
            if pictures:
                read.words.extend(_picture_words(page, data, number, tesseract, read.words))
            pages.append(read)
    return pages


def read_region(
    data: bytes, mime: str, page: int, box: tuple[float, float, float, float], tesseract: str
) -> str:
    """OCR one boxed area of a page. `box` is x, y, width and height as fractions."""
    image = render_page(data, mime, page, _OCR_SIDE)
    x, y, width, height = box
    left, top = int(x * image.width), int(y * image.height)
    right = min(image.width, int((x + width) * image.width))
    bottom = min(image.height, int((y + height) * image.height))
    if right - left < 4 or bottom - top < 4:
        return ""
    crop = image.crop((left, top, right, bottom))
    # Tesseract reads small text better when it is enlarged.
    if crop.height < 100:
        crop = crop.resize((crop.width * 3, crop.height * 3), Image.Resampling.LANCZOS)
    rows = lines([Page(page, ocr_words(crop, tesseract))])
    return "\n".join(line.text for line in rows)
