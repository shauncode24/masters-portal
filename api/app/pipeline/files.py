"""Telling what a file really is, and turning its pages into images."""

import threading
from io import BytesIO

import pillow_heif
import pypdfium2 as pdfium
from PIL import Image, ImageOps

pillow_heif.register_heif_opener()
# Covers large phone photos; anything bigger is refused as a decompression bomb.
Image.MAX_IMAGE_PIXELS = 80_000_000

# PDFium is not thread-safe, and requests run in a thread pool.
_PDFIUM = threading.Lock()

PDF = "application/pdf"
HEIC = "image/heic"
EXTENSIONS = {
    PDF: "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    HEIC: "heic",
}
_HEIF_BRANDS = {b"heic", b"heix", b"heif", b"hevc", b"mif1", b"msf1"}


class BadFile(ValueError):
    """The file is not a supported type, or cannot be opened."""


def sniff(data: bytes) -> str:
    """The type from the content. The name and the browser's claim are not trusted."""
    if data.startswith(b"%PDF-"):
        return PDF
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[4:8] == b"ftyp" and data[8:12] in _HEIF_BRANDS:
        return HEIC
    raise BadFile("Use a PDF, JPEG, PNG, WebP or HEIC file.")


def _open_image(data: bytes) -> Image.Image:
    try:
        image = Image.open(BytesIO(data))
        image.load()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as error:
        raise BadFile("The image could not be opened. It may be damaged or too large.") from error
    # Phones record rotation instead of turning the pixels.
    return ImageOps.exif_transpose(image).convert("RGB")


def page_count(data: bytes, mime: str) -> int:
    """Also proves the file opens."""
    if mime != PDF:
        _open_image(data)
        return 1
    with _PDFIUM:
        try:
            document = pdfium.PdfDocument(data)
        except pdfium.PdfiumError as error:
            raise BadFile("The PDF could not be opened. Is it password protected?") from error
        try:
            return len(document)
        finally:
            document.close()


def to_jpeg(data: bytes) -> bytes:
    output = BytesIO()
    _open_image(data).save(output, "JPEG", quality=90)
    return output.getvalue()


def render_page(data: bytes, mime: str, number: int, max_side: int) -> Image.Image:
    """One page, counted from 1, with its longer side at most `max_side` pixels."""
    if mime == PDF:
        with _PDFIUM:
            document = pdfium.PdfDocument(data)
            try:
                page = document[number - 1]
                scale = max_side / max(page.get_size())
                return page.render(scale=scale).to_pil().convert("RGB")
            finally:
                document.close()
    image = _open_image(data)
    image.thumbnail((max_side, max_side))
    return image
