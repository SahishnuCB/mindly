from pathlib import Path
import re

import pymupdf

from ocr import OcrError, recognize


PAGE_LABEL = re.compile(r"(?:page\s*)?\d{1,4}(?:\s*(?:of|/)\s*\d{1,4})?", re.I)

MAX_PAGES = 300

MAX_PAGE_CHARACTERS = 50_000

MAX_DOCUMENT_CHARACTERS = 1_000_000


class ExtractionError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def extract_text_from_pdf(pdf_path: str) -> dict:
    path = Path(pdf_path)

    if not path.is_file():
        raise ExtractionError("FILE_NOT_FOUND")

    pages = []
    total_characters = 0

    try:
        with pymupdf.open(path) as document:

            if not document.is_pdf:
                raise ExtractionError("INVALID_PDF")

            if document.needs_pass:
                raise ExtractionError(
                    "PDF_PASSWORD_REQUIRED"
                )

            if document.page_count == 0:
                raise ExtractionError("EMPTY_PDF")

            if document.page_count > MAX_PAGES:
                raise ExtractionError(
                    "PAGE_LIMIT_EXCEEDED"
                )

            for page_number, page in enumerate(
                document,
                start=1,
            ):
                text = page.get_text("text").strip()

                # A page number alone does not make a scanned page searchable.
                # Never append a duplicate OCR layer to existing selectable prose.
                used_ocr = False
                if (not text or PAGE_LABEL.fullmatch(text)) and page.get_image_info():
                    try:
                        recognized = recognize(page)
                    except OcrError as error:
                        raise ExtractionError(str(error)) from error
                    if recognized:
                        text = recognized
                        used_ocr = True

                character_count = len(text)

                if character_count > MAX_PAGE_CHARACTERS:
                    raise ExtractionError(
                        "TEXT_LIMIT_EXCEEDED"
                    )

                total_characters += character_count

                if (
                    total_characters >
                    MAX_DOCUMENT_CHARACTERS
                ):
                    raise ExtractionError(
                        "TEXT_LIMIT_EXCEEDED"
                    )

                pages.append(
                    {
                        "pageNumber": page_number,
                        "text": text,
                        "characterCount": character_count,
                        "ocr": used_ocr,
                    }
                )

    except (
        pymupdf.FileDataError,
        pymupdf.EmptyFileError,
    ):
        raise ExtractionError("INVALID_PDF") from None

    except FileNotFoundError:
        raise ExtractionError("FILE_NOT_FOUND") from None

    if total_characters == 0:
        raise ExtractionError(
            "NO_EXTRACTABLE_TEXT"
        )

    return {
        "fileName": path.name,
        "pageCount": len(pages),
        "pages": pages,
        "totalCharacterCount": total_characters,
    }
