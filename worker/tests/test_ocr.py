import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pymupdf

from extract_text import ExtractionError, extract_text_from_pdf
from ocr import OcrError, render_dpi


def scan(doc, footer=False):
    with pymupdf.open() as original:
        source = original.new_page(width=480, height=250)
        source.insert_text((25, 65), "A control system uses feedback.", fontsize=20)
        image = source.get_pixmap(dpi=200).tobytes("png")
    page = doc.new_page(width=480, height=250)
    page.insert_image(page.rect, stream=image)
    if footer:
        page.insert_text((215, 230), "Page 2 of 4")
    else:
        assert not page.get_text().strip()


class ScanTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.file = Path(directory.name) / "test.pdf"
        self.doc = pymupdf.open()
        self.addCleanup(self.doc.close)

    def extract(self):
        self.doc.save(self.file)
        return extract_text_from_pdf(str(self.file))

    def test_scans_and_native_text_keep_page_order(self):
        self.doc.new_page().insert_text((50, 50), "Native text.")
        scan(self.doc, footer=True)
        self.doc.new_page()
        scan(self.doc)
        result = self.extract()
        pages = result["pages"]
        self.assertEqual([p["ocr"] for p in pages], [False, True, False, True])
        self.assertEqual(pages[0]["text"], "Native text.")
        self.assertEqual(pages[2]["text"], "")
        for index in (1, 3):
            self.assertIn("A control system uses feedback.", pages[index]["text"])
            self.assertEqual(pages[index]["pageNumber"], index + 1)
        self.assertEqual(result["totalCharacterCount"], sum(len(p["text"]) for p in pages))

    def test_native_text_does_not_need_ocr(self):
        self.doc.new_page().insert_text((50, 50), "Readable.")
        with patch("ocr.DATA_DIR", self.file.parent):
            self.assertFalse(self.extract()["pages"][0]["ocr"])

    def test_existing_text_layer_is_not_duplicated(self):
        scan(self.doc)
        self.doc[0].insert_text((25, 65), "A control system uses feedback.")
        with patch("extract_text.recognize", side_effect=AssertionError):
            page = self.extract()["pages"][0]
        self.assertEqual(page["text"], "A control system uses feedback.")
        self.assertFalse(page["ocr"])

    def test_missing_data_is_actionable(self):
        scan(self.doc)
        with patch("ocr.DATA_DIR", self.file.parent):
            with self.assertRaisesRegex(ExtractionError, "OCR_UNAVAILABLE"):
                self.extract()

    def test_blank_document_still_fails(self):
        self.doc.new_page()
        with self.assertRaisesRegex(ExtractionError, "NO_EXTRACTABLE_TEXT"):
            self.extract()

    def test_render_budget(self):
        self.assertLess(render_dpi(2000, 3000), 220)
        with self.assertRaisesRegex(OcrError, "OCR_PAGE_TOO_LARGE"):
            render_dpi(1_000_000, 100)

    def test_ocr_obeys_text_limit(self):
        scan(self.doc)
        with patch("extract_text.recognize", return_value="x" * 50001):
            with self.assertRaisesRegex(ExtractionError, "TEXT_LIMIT_EXCEEDED"):
                self.extract()
