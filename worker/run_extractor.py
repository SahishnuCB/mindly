import json
import sys

from extract_text import extract_text_from_pdf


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
