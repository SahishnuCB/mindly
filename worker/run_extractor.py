import json
import sys

MAX_SENTENCES = 25_000

MAX_SENTENCE_CHARACTERS = 20_000


def emit(payload: dict) -> None:
    print(
        json.dumps(
            payload,
            ensure_ascii=True,
            separators=(",", ":"),
        )
    )


def fail(code: str, exit_code: int = 1) -> int:
    emit(
        {
            "status": "error",
            "errorCode": code,
        }
    )

    return exit_code


def main() -> int:
    if len(sys.argv) != 2:
        return fail("INVALID_ARGUMENTS", 2)

    try:
        from extract_text import (
            extract_text_from_pdf,
            ExtractionError,
        )

        from process_text import process_pages

    except ImportError:
        return fail("EXTRACTOR_UNAVAILABLE")

    pdf_path = sys.argv[1]

    try:
        result = extract_text_from_pdf(pdf_path)

        processed_text = process_pages(result["pages"])

        sentences = processed_text["sentences"]

        if len(sentences) > MAX_SENTENCES:
            raise ExtractionError("SENTENCE_LIMIT_EXCEEDED")

        if any(len(sentence) > MAX_SENTENCE_CHARACTERS for sentence in sentences):
            raise ExtractionError("SENTENCE_LIMIT_EXCEEDED")

        # Load the NLP model only after PDF validation.

        from extract_concepts import extract_knowledge

        knowledge = extract_knowledge(
            processed_text["pages"],
            result["pages"],
        )

        # The database stores the original filename.
        # Don't expose the internal storage filename.

        result.pop("fileName", None)

        result["processedText"] = processed_text
        result["concepts"] = knowledge["concepts"]
        result["relationships"] = knowledge["relationships"]

        emit(
            {
                "status": "success",
                "data": result,
            }
        )

        return 0

    except ExtractionError as error:
        return fail(error.code, 2)

    except Exception:
        return fail("EXTRACTION_FAILED")


if __name__ == "__main__":
    sys.exit(main())
