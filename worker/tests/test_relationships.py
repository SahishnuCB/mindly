import unittest

from process_text import process_pages
from extract_concepts import extract_knowledge


def analyze(source_pages, limit=20):
    processed = process_pages(source_pages)

    return extract_knowledge(
        processed["pages"],
        source_pages,
        limit,
    )


class RelationshipTests(unittest.TestCase):

    def test_explicit_relationships(self):
        source_pages = [
            {
                "pageNumber": 1,
                "text": (
                    "A control system uses feedback.\n"
                    "Negative feedback reduces error.\n"
                    "A controller requires a reference input."
                ),
            },
            {
                "pageNumber": 2,
                "text": (
                    "A control system uses feedback.\n"
                    "An operating system manages computer resources."
                ),
            },
        ]

        result = analyze(source_pages)

        names = {concept["id"]: concept["name"] for concept in result["concepts"]}

        relationships = {
            (
                names[item["sourceConceptId"]],
                item["type"],
                names[item["targetConceptId"]],
            ): item
            for item in result["relationships"]
        }

        expected = {
            ("control system", "uses", "feedback"),
            ("negative feedback", "reduces", "error"),
            ("controller", "requires", "reference input"),
            ("operating system", "manages", "computer resource"),
        }

        self.assertEqual(
            set(relationships),
            expected,
        )

        repeated = relationships[("control system", "uses", "feedback")]

        self.assertEqual(repeated["frequency"], 2)

        self.assertEqual(
            {item["pageNumber"] for item in repeated["evidence"]},
            {1, 2},
        )

        sources = {page["pageNumber"]: page["text"] for page in source_pages}

        for relationship in relationships.values():
            for item in relationship["evidence"]:
                source = sources[item["pageNumber"]]

                self.assertEqual(
                    item["quote"],
                    source[item["startOffset"] : item["endOffset"]],
                )

    def test_reject_ambiguous_relationships(self):
        source_pages = [
            {
                "pageNumber": 1,
                "text": (
                    "A controller does not use a sensor.\n"
                    "A controller may use a sensor.\n"
                    "A controller uses a sensor and an actuator.\n"
                    "Feedback and noise reduce error.\n"
                    "A system uses a system.\n"
                    "Does a controller use a sensor?"
                ),
            },
        ]

        result = analyze(source_pages)

        self.assertEqual(
            result["relationships"],
            [],
        )

    def test_no_dangling_relationships(self):
        source_pages = [
            {
                "pageNumber": 1,
                "text": "A control system uses feedback.",
            },
        ]

        result = analyze(source_pages, limit=1)

        self.assertEqual(len(result["concepts"]), 1)
        self.assertEqual(result["relationships"], [])

    def test_page_heading_does_not_hide_relationship(self):
        source_pages = [
            {
                "pageNumber": 1,
                "text": (
                    "Closed-loop systems\n"
                    "A closed-loop control system uses feedback."
                ),
            },
        ]

        result = analyze(source_pages)

        names = {
            concept["id"]: concept["name"]
            for concept in result["concepts"]
        }

        self.assertEqual(len(result["relationships"]), 1)

        relationship = result["relationships"][0]

        self.assertEqual(
            names[relationship["sourceConceptId"]],
            "closed-loop control system",
        )

        self.assertEqual(relationship["type"], "uses")

        self.assertEqual(
            names[relationship["targetConceptId"]],
            "feedback",
        )

        self.assertEqual(
            relationship["evidence"][0]["quote"],
            "A closed-loop control system uses feedback.",
        )


if __name__ == "__main__":
    unittest.main()
