"""Local OCR for English scans using the Tesseract engine bundled with PyMuPDF."""

from math import floor, sqrt
from pathlib import Path
import sys

import pymupdf

DATA_DIR = Path(sys.prefix) / "share" / "tessdata"
MAX_PIXELS = 6_000_000
MAX_SIDE = 4096


class OcrError(Exception):
    pass


def render_dpi(width, height):
    # PDF dimensions use points. Leave room for rounding to whole pixels.
    if width <= 0 or height <= 0:
        raise OcrError("OCR_PAGE_TOO_LARGE")
    scale = min((MAX_SIDE - 1) / max(width, height),
                sqrt((MAX_PIXELS - 2 * MAX_SIDE) / (width * height)))
    dpi = min(220, floor(72 * scale))
    if dpi < 1:
        raise OcrError("OCR_PAGE_TOO_LARGE")
    return dpi


def recognize(page):
    if not (DATA_DIR / "eng.traineddata").is_file():
        raise OcrError("OCR_UNAVAILABLE")
    dpi = render_dpi(page.rect.width, page.rect.height)
    try:
        layer = page.get_textpage_ocr(
            language="eng", dpi=dpi, full=True, tessdata=str(DATA_DIR)
        )
        return layer.extractText().strip()
    except (RuntimeError, ValueError) as error:
        raise OcrError("OCR_FAILED") from error


def check_ocr():
    with pymupdf.open() as doc:
        page = doc.new_page(width=320, height=120)
        page.insert_text((25, 60), "English document", fontsize=20)
        if "English" not in recognize(page):
            raise OcrError("OCR_FAILED")
