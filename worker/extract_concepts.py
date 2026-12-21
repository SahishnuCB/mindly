import re
import spacy
from collections import Counter, defaultdict

nlp = spacy.load("en_core_web_sm")

GENERIC_CONCEPTS = {
    "example",
    "type",
    "value",
    "thing",
    "case",
    "difference",
    "change",
    "effect",
    "quantity",
    "condition",
    "presence",
    "part",
    "way",
    "kind",
    "number",
    "section",
    "figure",
    "table",
    "page",
    "result",
}


def normalize_concept(chunk):
    words = []

    for token in chunk:
        if token.is_stop or token.is_space:
            continue

        if token.is_punct and token.text != "-":
            continue

        words.append(token.lemma_.lower())

    concept = " ".join(words)
    concept = concept.replace(" - ", "-")

    return concept.strip()


def is_valid_concept(concept):
    if concept in GENERIC_CONCEPTS:
        return False

    if len(concept) < 3:
        return False

    words = concept.split()

    if len(words) > 6:
        return False

    if not any(char.isalpha() for char in concept):
        return False

    digit_count = sum(char.isdigit() for char in concept)

    if digit_count / len(concept) > 0.2:
        return False

    if not concept[0].isalpha():
        return False

    if not concept[-1].isalnum():
        return False

    if not re.fullmatch(r"[a-z0-9]+(?:[ -][a-z0-9]+)*", concept):
        return False

    if any(len(word) == 1 for word in words):
        return False

    if len(words) != len(set(words)):
        return False

    return True


def calculate_score(concept, frequency):
    word_count = len(concept.split())

    phrase_weight = 1 + (word_count - 1) * 0.5

    return frequency * phrase_weight


def extract_concepts(pages, limit=20):
    concept_counts = Counter()
    concept_pages = defaultdict(set)

    for page in pages:
        page_number = page["pageNumber"]
        sentences = page["sentences"]

        for doc in nlp.pipe(sentences, batch_size=32):
            for chunk in doc.noun_chunks:
                concept = normalize_concept(chunk)

                if is_valid_concept(concept):
                    concept_counts[concept] += 1
                    concept_pages[concept].add(page_number)

    ranked_concepts = sorted(
        concept_counts.items(),
        key=lambda item: calculate_score(item[0], item[1]),
        reverse=True,
    )[:limit]

    concepts = []

    for index, (name, frequency) in enumerate(
        ranked_concepts,
        start=1,
    ):
        concepts.append(
            {
                "id": f"concept-{index}",
                "name": name,
                "frequency": frequency,
                "pages": sorted(concept_pages[name]),
            }
        )

    return concepts
