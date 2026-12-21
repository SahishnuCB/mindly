import json
import sys
from process_text import process_pages
from extract_text import extract_text_from_pdf
from extract_concepts import extract_concepts


def main():
    if len(sys.argv) < 2:
        print(
            json.dumps(
                {
                    "status": "error",
                    "message": "No PDF path was provided.",
                }
            )
        )
        return

    pdf_path = sys.argv[1]

    try:
        result = extract_text_from_pdf(pdf_path)
        processed_text = process_pages(result["pages"])

        concepts = extract_concepts(processed_text["sentences"])

        result["processedText"] = processed_text
        result["concepts"] = concepts

        print(
            json.dumps(
                {
                    "status": "success",
                    "data": result,
                }
            )
        )

    except Exception as error:
        print(
            json.dumps(
                {
                    "status": "error",
                    "message": str(error),
                }
            )
        )


if __name__ == "__main__":
    main()
