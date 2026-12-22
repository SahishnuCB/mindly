DIRECT_RELATIONSHIPS = {
    "use": "uses",
    "require": "requires",
    "contain": "contains",
    "reduce": "reduces",
    "produce": "produces",
    "manage": "manages",
    "regulate": "regulates",
    "define": "defines",
    "describe": "describes",
}

UNCERTAINTY_MARKERS = {
    "not",
    "never",
    "no",
    "neither",
    "nor",
    "if",
    "unless",
    "whether",
    "may",
    "might",
    "could",
    "can",
    "would",
    "possibly",
    "perhaps",
}


def detect_relationship(doc, concepts):
    if len(list(doc.sents)) != 1:
        return None

    if doc.text.rstrip().endswith("?"):
        return None

    if any(token.dep_ == "neg" or token.lower_ in UNCERTAINTY_MARKERS for token in doc):
        return None

    roots = [token for token in doc if token.dep_ == "ROOT" and token.pos_ == "VERB"]

    if len(roots) != 1:
        return None

    verb = roots[0]

    relationship = DIRECT_RELATIONSHIPS.get(verb.lemma_.lower())

    if relationship is None:
        return None

    subjects = [
        (chunk, name)
        for chunk, name in concepts
        if chunk.root.dep_ == "nsubj" and chunk.root.head.i == verb.i
    ]

    objects = [
        (chunk, name)
        for chunk, name in concepts
        if chunk.root.dep_ in {"dobj", "obj"} and chunk.root.head.i == verb.i
    ]

    if len(subjects) != 1 or len(objects) != 1:
        return None

    subject_chunk, source = subjects[0]
    object_chunk, target = objects[0]

    if source == target:
        return None

    for token in (
        verb,
        subject_chunk.root,
        object_chunk.root,
    ):
        if any(child.dep_ == "conj" for child in token.children):
            return None

    return {
        "sourceName": source,
        "targetName": target,
        "type": relationship,
    }
