import unittest

from process_text import process_pages, clean_text
from extract_concepts import extract_concepts


class ConceptEvidenceTests(unittest.TestCase):

    def test_sentence_offsets(self):
        raw = (
            "Feedback improves accuracy.\n"
            "Trans-\nfer functions describe systems.\n"
            "Feedback improves accuracy."
        )

        result = process_pages([{"pageNumber": 1, "text": raw}])

        page = result["pages"][0]

        self.assertEqual(page["sentenceCount"], 3)

        for sentence, span in zip(
            page["sentences"],
            page["sentenceSpans"],
            strict=True,
        ):
            quote = raw[span["startOffset"] : span["endOffset"]]

            self.assertEqual(clean_text(quote), sentence)

        self.assertNotEqual(
            page["sentenceSpans"][0],
            page["sentenceSpans"][2],
        )

    def test_concept_evidence(self):
        source_pages = [
            {
                "pageNumber": 1,
                "text": (
                    "Overview \U0001f680.\n"
                    "Negative feed-\nback reduces error.\n"
                    + "Negative feedback reduces error.\n" * 5
                ),
            },
            {
                "pageNumber": 2,
                "text": "Negative feedback improves accuracy.",
            },
        ]

        processed = process_pages(source_pages)

        concepts = extract_concepts(
            processed["pages"],
            source_pages,
        )

        concept = next(item for item in concepts if item["name"] == "negative feedback")

        self.assertEqual(concept["frequency"], 7)
        self.assertEqual(concept["pages"], [1, 2])
        self.assertEqual(len(concept["evidence"]), 5)

        evidence_pages = {item["pageNumber"] for item in concept["evidence"]}

        self.assertEqual(evidence_pages, {1, 2})

        sources = {page["pageNumber"]: page["text"] for page in source_pages}

        for item in concept["evidence"]:
            source = sources[item["pageNumber"]]

            self.assertEqual(
                item["quote"],
                source[item["startOffset"] : item["endOffset"]],
            )


if __name__ == "__main__":
    unittest.main()
