import spacy
from collections import Counter

nlp = spacy.load("en_core_web_sm")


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
    if len(concept) < 3:
        return False

    if not any(char.isalpha() for char in concept):
        return False

    return True


def extract_concepts(sentences, limit=20):
    concept_counts = Counter()

    for doc in nlp.pipe(sentences, batch_size=32):
        for chunk in doc.noun_chunks:
            concept = normalize_concept(chunk)

            if is_valid_concept(concept):
                concept_counts[concept] += 1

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
