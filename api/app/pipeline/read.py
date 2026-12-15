"""Getting words and their positions out of a page: the text layer, or else OCR."""

import subprocess
from dataclasses import dataclass, field
from io import BytesIO

import pdfplumber
from PIL import Image

from .files import PDF, render_page

# Fewer words than this and a PDF page is treated as a scan.
_MIN_TEXT_WORDS = 5
_OCR_SIDE = 2800
_OCR_TIMEOUT = 120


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


def lines(pages: list[Page]) -> list[Line]:
    """Words that sit on the same row, joined left to right."""
    result = []
    for page in pages:
        rows: list[list[Word]] = []
        for word in sorted(page.words, key=lambda w: (w.top + w.bottom) / 2):
            middle = (word.top + word.bottom) / 2
            row = rows[-1] if rows else None
            if row and abs(middle - (row[0].top + row[0].bottom) / 2) < 0.6 * (
                row[0].bottom - row[0].top
            ):
                row.append(word)
            else:
                rows.append([word])
        for row in rows:
            row.sort(key=lambda w: w.x0)
            result.append(
                Line(
                    page.number,
                    " ".join(w.text for w in row),
                    sum(w.confidence for w in row) / len(row),
                )
            )
    return result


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
    return result.stdout.decode("utf-8", errors="replace")


def ocr_words(image: Image.Image, command: str, mode: int = 6) -> list[Word]:
    width, height = image.size
    words = []
    for row in _tesseract(image, command, mode).splitlines()[1:]:
        cells = row.split("\t")
        # Level 5 is a word; the columns are fixed by tesseract's TSV format.
        if len(cells) != 12 or cells[0] != "5" or not cells[11].strip():
            continue
        left, top, w, h = (int(c) for c in cells[6:10])
        words.append(
            Word(
                cells[11].strip(),
                left / width,
                top / height,
                (left + w) / width,
                (top + h) / height,
                max(float(cells[10]), 0),
            )
        )
    return words


def _text_layer(page, number: int) -> Page:
    words = [
        Word(
            w["text"],
            w["x0"] / page.width,
            w["top"] / page.height,
            w["x1"] / page.width,
            w["bottom"] / page.height,
        )
        for w in page.extract_words()
    ]
    tables = [
        [[(cell or "").replace("\n", " ").strip() for cell in row] for row in table]
        for table in page.extract_tables()
    ]
    return Page(number, words, tables)


def read_pages(
    data: bytes, mime: str, page_total: int, tesseract: str, first: int = 1
) -> list[Page]:
    """`page_total` pages from page `first` on."""
    def scan(number: int) -> Page:
        return Page(number, ocr_words(render_page(data, mime, number, _OCR_SIDE), tesseract))

    if mime != PDF:
        return [scan(1)]
    pages = []
    with pdfplumber.open(BytesIO(data)) as document:
        for number, page in enumerate(document.pages[first - 1 : first - 1 + page_total], start=first):
            read = _text_layer(page, number)
            pages.append(read if len(read.words) >= _MIN_TEXT_WORDS else scan(number))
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
