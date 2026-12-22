import re
import spacy
from extract_relationships import detect_relationship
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

        if token.pos_ == "ADJ" or token.tag_ in {"VBN", "VBG"}:
            words.append(token.text.lower())
        else:
            words.append(token.lemma_.lower())

    concept = " ".join(words)
    concept = concept.replace(" - ", "-")

    return concept.strip()


def is_valid_concept(concept):
    if concept in GENERIC_CONCEPTS:
        return False

    if len(concept) < 3 or len(concept) > 200:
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


MAX_EVIDENCE_PER_CONCEPT = 5


def record_evidence(evidence, page_number, span):
    candidate = {
        "pageNumber": page_number,
        "startOffset": span["startOffset"],
        "endOffset": span["endOffset"],
    }

    if candidate in evidence:
        return

    if len(evidence) < MAX_EVIDENCE_PER_CONCEPT:
        evidence.append(candidate)
        return

    # Prefer evidence from different pages.

    page_counts = Counter(item["pageNumber"] for item in evidence)

    if page_number in page_counts:
        return

    for index in range(len(evidence) - 1, -1, -1):
        existing_page = evidence[index]["pageNumber"]

        if page_counts[existing_page] > 1:
            evidence[index] = candidate
            return


MAX_RELATIONSHIPS = 30


def build_evidence(spans, source_texts):
    evidence = []

    for item in sorted(
        spans,
        key=lambda item: (
            item["pageNumber"],
            item["startOffset"],
        ),
    ):
        source = source_texts[item["pageNumber"]]

        start = item["startOffset"]
        end = item["endOffset"]

        if not 0 <= start < end <= len(source):
            raise ValueError("Invalid source span.")

        evidence.append(
            {
                **item,
                "quote": source[start:end],
            }
        )

    return evidence


def extract_knowledge(pages, source_pages, limit=20):
    concept_counts = Counter()
    concept_pages = defaultdict(set)
    concept_evidence = defaultdict(list)

    relationship_counts = Counter()
    relationship_evidence = defaultdict(list)

    source_texts = {page["pageNumber"]: page["text"] for page in source_pages}

    for page in pages:
        page_number = page["pageNumber"]
        sentences = page["sentences"]
        spans = page["sentenceSpans"]

        documents = nlp.pipe(
            sentences,
            batch_size=32,
        )

        for doc, span in zip(
            documents,
            spans,
            strict=True,
        ):
            recognized_concepts = []

            for chunk in doc.noun_chunks:
                concept = normalize_concept(chunk)

                if not is_valid_concept(concept):
                    continue

                concept_counts[concept] += 1
                concept_pages[concept].add(page_number)

                recognized_concepts.append((chunk, concept))

                record_evidence(
                    concept_evidence[concept],
                    page_number,
                    span,
                )

            relationship = detect_relationship(
                doc,
                recognized_concepts,
            )

            if relationship:
                key = (
                    relationship["sourceName"],
                    relationship["targetName"],
                    relationship["type"],
                )

                relationship_counts[key] += 1

                record_evidence(
                    relationship_evidence[key],
                    page_number,
                    span,
                )

    ranked_concepts = sorted(
        concept_counts.items(),
        key=lambda item: (
            -calculate_score(item[0], item[1]),
            item[0],
        ),
    )[:limit]

    concepts = []
    concept_ids = {}

    for index, (name, frequency) in enumerate(
        ranked_concepts,
        start=1,
    ):
        concept_id = f"concept-{index}"

        concept_ids[name] = concept_id

        concepts.append(
            {
                "id": concept_id,
                "name": name,
                "frequency": frequency,
                "pages": sorted(concept_pages[name]),
                "evidence": build_evidence(
                    concept_evidence[name],
                    source_texts,
                ),
            }
        )

    ranked_relationships = sorted(
        (
            (key, frequency)
            for key, frequency in relationship_counts.items()
            if key[0] in concept_ids and key[1] in concept_ids
        ),
        key=lambda item: (
            -item[1],
            item[0],
        ),
    )[:MAX_RELATIONSHIPS]

    relationships = []

    for index, (key, frequency) in enumerate(
        ranked_relationships,
        start=1,
    ):
        source, target, relationship_type = key

        relationships.append(
            {
                "id": f"relationship-{index}",
                "sourceConceptId": concept_ids[source],
                "targetConceptId": concept_ids[target],
                "type": relationship_type,
                "frequency": frequency,
                "evidence": build_evidence(
                    relationship_evidence[key],
                    source_texts,
                ),
            }
        )

    return {
        "concepts": concepts,
        "relationships": relationships,
    }


def extract_concepts(pages, source_pages, limit=20):
    return extract_knowledge(
        pages,
        source_pages,
        limit,
    )["concepts"]
