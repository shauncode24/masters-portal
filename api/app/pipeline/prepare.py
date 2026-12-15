"""Cleaning a page image for OCR.

Marksheets are often printed on tinted paper with security patterns and ruled tables. Plain
grayscale turns all of that as dark as the text, so there is a second, cleaned reading to
compare with it: red and pink ink are dropped, the paper is evened out, the page is reduced to
black and white, and the table lines are erased so they stop being read as characters.
"""

import numpy as np
from PIL import Image, ImageFilter

# Sizes are for a page about 2800 pixels tall, and scale with the image.
_REFERENCE_SIDE = 2800
_LINE_LENGTH = 80
_LOCAL_OFFSET = 15
# Straightening: the largest tilt looked for, and the smallest one worth correcting.
_MAX_TILT = 8.0
_MIN_TILT = 0.25
_TILT_SIDE = 700
# Pixels that are this dark in every colour channel are ink; coloured shapes are lighter.
_DARK_LIMIT = 120


def _stretch(gray: np.ndarray) -> np.ndarray:
    low, high = np.percentile(gray, (2, 98))
    scaled = (gray.astype(np.float32) - low) * 255 / max(float(high - low), 1.0)
    return np.clip(scaled, 0, 255).astype(np.uint8)


def _even_paper(gray: np.ndarray) -> np.ndarray:
    """Divide out the paper colour and shading, found at a fraction of the size."""
    height, width = gray.shape
    small = Image.fromarray(gray).resize(
        (max(width // 4, 1), max(height // 4, 1)), Image.Resampling.BOX
    )
    # The lightest nearby pixel is paper; text is thinner than the window.
    paper = small.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(6))
    paper = np.asarray(paper.resize((width, height), Image.Resampling.BILINEAR))
    scaled = gray.astype(np.float32) / np.maximum(paper, 1) * 255
    return np.clip(scaled, 0, 255).astype(np.uint8)


def _black_and_white(gray: np.ndarray, scale: float) -> np.ndarray:
    """A pixel is ink when it is darker than its surroundings."""
    surroundings = Image.fromarray(gray).filter(ImageFilter.GaussianBlur(max(2.0, 7 * scale)))
    return np.where(gray > np.asarray(surroundings).astype(np.int16) - _LOCAL_OFFSET, 255, 0).astype(
        np.uint8
    )


def _long_runs(ink: np.ndarray, length: int) -> np.ndarray:
    """Ink along rows that lies in a run of at least `length` pixels.

    Counts stay under the page's side (at most a few thousand), so 16 bits are enough.
    """
    width = ink.shape[1]
    if length >= width:
        return np.zeros_like(ink, dtype=bool)
    total = np.pad(np.cumsum(ink, axis=1, dtype=np.int16), ((0, 0), (1, 0)))
    starts = np.zeros(ink.shape, dtype=np.int16)
    starts[:, : width - length + 1] = (total[:, length:] - total[:, :-length]) == length
    spread = np.pad(np.cumsum(starts, axis=1, dtype=np.int16), ((0, 0), (length, 0)))
    return (spread[:, length:] - spread[:, :-length]) > 0


def cleaned(image: Image.Image) -> Image.Image:
    scale = max(image.size) / _REFERENCE_SIDE
    # The lightest channel: red and pink stay light, black text stays dark.
    gray = np.asarray(image.convert("RGB")).max(axis=2)
    page = _black_and_white(_even_paper(_stretch(gray)), scale)

    ink = page == 0
    length = max(40, int(_LINE_LENGTH * scale))
    lines = _long_runs(ink, length) | _long_runs(ink.T, length).T
    mask = Image.fromarray((lines * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))
    page[np.asarray(mask) > 0] = 255
    return Image.fromarray(page)


def _sharpness(ink: Image.Image, angle: float) -> float:
    """Large when the rows of text line up with the pixel rows."""
    turned = ink.rotate(angle, resample=Image.Resampling.BILINEAR)
    profile = np.asarray(turned, dtype=np.float32).sum(axis=1)
    return float((np.diff(profile) ** 2).sum())


def tilt(image: Image.Image) -> float:
    """Degrees, anticlockwise, that straighten the page. 0 when it is already straight."""
    if min(image.size) < 300:
        return 0.0
    ratio = _TILT_SIDE / max(image.size)
    small = image.convert("RGB").resize(
        (max(int(image.width * ratio), 1), max(int(image.height * ratio), 1)),
        Image.Resampling.BOX,
    )
    gray = np.asarray(small).max(axis=2)
    ink = Image.fromarray(((gray < np.percentile(gray, 8)) * 255).astype(np.uint8))
    coarse = [step / 2 for step in range(-int(_MAX_TILT * 2), int(_MAX_TILT * 2) + 1)]
    best = max(coarse, key=lambda angle: _sharpness(ink, angle))
    fine = [best + step / 10 for step in range(-5, 6)]
    best = max(fine, key=lambda angle: _sharpness(ink, angle))
    return best if abs(best) >= _MIN_TILT else 0.0


def straightened(image: Image.Image) -> Image.Image:
    angle = tilt(image)
    if not angle:
        return image
    return image.convert("RGB").rotate(
        angle, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=(255, 255, 255)
    )


def dark_ink(image: Image.Image) -> Image.Image:
    """Only the near-black pixels. Black numbers over a coloured bar or arc are left alone
    on white, where plain grayscale would read the colour as dark as the text."""
    lightest = np.asarray(image.convert("RGB")).max(axis=2)
    return Image.fromarray(np.where(lightest < _DARK_LIMIT, 0, 255).astype(np.uint8))
