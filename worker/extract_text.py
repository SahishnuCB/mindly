from pathlib import Path

import pymupdf


def extract_text_from_pdf(pdf_path: str) -> dict:
    path = Path(pdf_path)

    if not path.exists():
        raise FileNotFoundError(f"PDF not found: {path}")

    pages = []

    with pymupdf.open(path) as document:
        for page_number, page in enumerate(document, start=1):
            text = page.get_text("text").strip()

            pages.append(
                {
                    "pageNumber": page_number,
                    "text": text,
                    "characterCount": len(text),
                }
            )

    return {
        "fileName": path.name,
        "pageCount": len(pages),
        "pages": pages,
        "totalCharacterCount": sum(page["characterCount"] for page in pages),
    }


if __name__ == "__main__":
    result = extract_text_from_pdf("sample.pdf")

    for page in result["pages"]:
        print(f"\n--- Page {page['pageNumber']} ---")
        print(page["text"])
