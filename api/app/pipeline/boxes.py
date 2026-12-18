"""Shaded form fields.

Forms such as test report forms print values in grey boxes. Page-wide OCR reads dark text on a
halftone grey fill badly, so each box is found and read on its own: only the box interior is
kept, and it is reduced to black and white at a cut-off chosen from its own pixels.
"""

import numpy as np
from PIL import Image, ImageFilter

# Working size for finding boxes: the page is shrunk by this factor.
_SHRINK = 4
# Grey levels of a box's fill. Paper and its patterns are lighter, ink is darker.
_FILL = (60, 185)
# The smallest box, in shrunk pixels, and the share of the box that must be fill.
_MIN_WIDTH, _MIN_HEIGHT = 12, 8
_MIN_FILLED = 0.7
# At full size, this share of a box must be fill. A line of text blurs to the same grey when
# the page is shrunk, but at full size it is mostly white paper.
_MIN_FULL_FILL = 0.5
# Fields are plain grey. Coloured bars and dark redaction boxes are something else.
_MAX_CHROMA = 20
# Larger than this share of the page it is a picture or a table band, not a field.
_MAX_WIDTH_SHARE, _MAX_HEIGHT_SHARE = 0.6, 0.08
# The interior starts this far in from the edge, to leave the box outline out.
_MARGIN = 0.1
ENLARGE = 3
PADDING = 40
# Share of a box interior that is ink: less is empty, more is not text.
_MIN_INK, _MAX_INK = 0.01, 0.4
# Cut-offs, as shares of the automatic one, darkest first: thin digits survive the darkest
# cut only when they are near-black, and a lighter cut lets the fill's texture through.
CUTS = (0.5, 0.65, 0.8)


def lightest(image: Image.Image) -> np.ndarray:
    """The lightest colour channel of each pixel: red and pink stay light, black stays dark."""
    return np.asarray(image.convert("RGB")).max(axis=2)


def find_boxes(image: Image.Image) -> list[tuple[int, int, int, int]]:
    """(left, top, right, bottom) of each shaded grey rectangle, in pixels of `image`."""
    rgb = np.asarray(image.convert("RGB"))
    lightest_channel, darkest_channel = rgb.max(axis=2), rgb.min(axis=2)
    size = (max(rgb.shape[1] // _SHRINK, 1), max(rgb.shape[0] // _SHRINK, 1))
    grey = np.asarray(
        Image.fromarray(lightest_channel).resize(size, Image.Resampling.BOX).filter(
            ImageFilter.BoxBlur(1)
        )
    )
    colour = np.asarray(
        Image.fromarray(lightest_channel - darkest_channel).resize(size, Image.Resampling.BOX)
    )
    inside = ((grey >= _FILL[0]) & (grey <= _FILL[1])).tolist()
    height, width = len(inside), len(inside[0])
    seen = [bytearray(width) for _ in range(height)]
    found = []
    for y in range(height):
        for x in range(width):
            if not inside[y][x] or seen[y][x]:
                continue
            stack, points = [(y, x)], []
            seen[y][x] = 1
            while stack:
                cy, cx = stack.pop()
                points.append((cy, cx))
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < height and 0 <= nx < width and inside[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = 1
                        stack.append((ny, nx))
            ys, xs = [p[0] for p in points], [p[1] for p in points]
            box_width, box_height = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
            if (
                box_width >= _MIN_WIDTH
                and box_height >= _MIN_HEIGHT
                and len(points) / (box_width * box_height) >= _MIN_FILLED
                and box_width <= _MAX_WIDTH_SHARE * width
                and box_height <= _MAX_HEIGHT_SHARE * height
                and colour[ys, xs].mean() <= _MAX_CHROMA
            ):
                box = (
                    min(xs) * _SHRINK, min(ys) * _SHRINK,
                    (max(xs) + 1) * _SHRINK, (max(ys) + 1) * _SHRINK,
                )
                region = lightest_channel[box[1]:box[3], box[0]:box[2]]
                if ((region >= _FILL[0]) & (region <= _FILL[1])).mean() >= _MIN_FULL_FILL:
                    found.append(box)
    return found


def _otsu(values: np.ndarray) -> int:
    """The grey level that best separates dark from light in `values`."""
    histogram = np.bincount(values.ravel(), minlength=256).astype(np.float64)
    total = histogram.sum()
    levels = np.arange(256)
    below = np.cumsum(histogram)
    weighted = np.cumsum(histogram * levels)
    above = total - below
    valid = (below > 0) & (above > 0)
    mean_below = np.where(valid, weighted / np.maximum(below, 1), 0)
    mean_above = np.where(valid, (weighted[-1] - weighted) / np.maximum(above, 1), 0)
    spread = np.where(valid, below * above * (mean_below - mean_above) ** 2, -1)
    return int(spread.argmax())


def interior(grey: np.ndarray, box: tuple[int, int, int, int]):
    """The grey levels inside a box, without its outline, where they start in the page, and the
    automatic cut-off between dark and light among them. None when the box is too small."""
    left, top, right, bottom = box
    margin = max(4, int(_MARGIN * min(right - left, bottom - top)))
    inner = grey[top + margin:bottom - margin, left + margin:right - margin]
    if inner.size == 0:
        return None
    return inner, (left + margin, top + margin), _otsu(inner)


def ink(inner: np.ndarray, automatic: int, cut: float) -> Image.Image | None:
    """The interior as black on white, enlarged and padded for OCR. None when it holds no ink,
    or so much that it cannot be text."""
    dark = inner <= automatic * cut
    if not _MIN_INK <= dark.mean() <= _MAX_INK:
        return None
    black = Image.fromarray(np.where(dark, 0, 255).astype(np.uint8))
    big = black.resize((black.width * ENLARGE, black.height * ENLARGE), Image.Resampling.LANCZOS)
    return Image.fromarray(np.pad(np.asarray(big), PADDING, constant_values=255))
