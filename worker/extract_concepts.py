import re
from collections import Counter

STOP_WORDS = {
    "the",
    "and",
    "for",
    "that",
    "with",
    "this",
    "from",
    "are",
    "was",
    "were",
    "have",
    "has",
    "had",
    "but",
    "not",
    "you",
    "your",
    "their",
    "they",
    "into",
    "can",
    "will",
    "would",
    "should",
    "could",
    "about",
    "which",
    "when",
    "where",
    "what",
    "who",
    "how",
}


def normalize_word(word):
    word = word.lower().strip("-")

    if word.endswith("ies") and len(word) > 4:
        return word[:-3] + "y"

    if word.endswith("s") and not word.endswith("ss") and len(word) > 4:
        return word[:-1]

    return word


def is_valid_concept(word):
    if word in STOP_WORDS:
        return False

    if len(word) < 3:
        return False

    if not re.fullmatch(r"[a-z]+(?:-[a-z]+)*", word):
        return False

    if word.startswith("icken"):
        return False

    return True


def extract_concepts(sentences, limit=20):
    concept_counts = Counter()

    for sentence in sentences:
        words = re.findall(
            r"\b[A-Za-z][A-Za-z-]{2,}\b",
            sentence,
        )

        for word in words:
            normalized_word = normalize_word(word)

            if is_valid_concept(normalized_word):
                concept_counts[normalized_word] += 1

    concepts = []

    for index, (name, frequency) in enumerate(
        concept_counts.most_common(limit),
        start=1,
    ):
        concepts.append(
            {
                "id": f"concept-{index}",
                "name": name,
                "frequency": frequency,
            }
        )

    return concepts
