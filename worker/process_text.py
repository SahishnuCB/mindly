import re


def clean_text(text):
    if not text:
        return ""

    text = text.replace("\r\n", "\n")
    text = text.replace("\r", "\n")

    text = re.sub(
        r"([A-Za-z])-\n([A-Za-z])",
        r"\1\2",
        text,
    )

    text = re.sub(r"\s+", " ", text)

    return text.strip()


def find_initial_heading(source_text):
    match = re.match(
        r"\A[ \t]*([^\r\n]+)(?:\r\n|\n|\r)" r"[ \t]*(?=(?:A|An|The)\s)",
        source_text,
    )

    if not match:
        return None

    heading = match.group(1).strip()

    if (
        not heading
        or not heading[0].isupper()
        or len(heading) > 80
        or len(heading.split()) > 8
        or not re.fullmatch(r"[\w]+(?:[ -]+[\w]+)*", heading)
    ):
        return None

    return match.end(1), match.end()


def split_sentence_spans(source_text):
    sentences = []
    spans = []

    def add_sentence(start, end):
        while start < end and source_text[start].isspace():
            start += 1

        while end > start and source_text[end - 1].isspace():
            end -= 1

        if start >= end:
            return

        sentence = clean_text(source_text[start:end])

        if not sentence:
            return

        sentences.append(sentence)

        spans.append(
            {
                "startOffset": start,
                "endOffset": end,
            }
        )

    start = 0

    heading = find_initial_heading(source_text)

    if heading:
        heading_end, next_start = heading

        add_sentence(0, heading_end)

        start = next_start

    for boundary in re.compile(
        r"(?<=[.!?])\s+"
    ).finditer(source_text, start):
        add_sentence(start, boundary.start())

        start = boundary.end()

    add_sentence(start, len(source_text))

    return sentences, spans


def split_into_sentences(text):
    sentences, _ = split_sentence_spans(text)

    return sentences


def process_pages(pages):
    processed_pages = []
    all_sentences = []

    for page in pages:
        page_text = page.get("text", "")

        sentences, sentence_spans = split_sentence_spans(page_text)

        processed_page = {
            "pageNumber": page["pageNumber"],
            "text": clean_text(page_text),
            "sentenceCount": len(sentences),
            "sentences": sentences,
            "sentenceSpans": sentence_spans,
        }

        processed_pages.append(processed_page)

        all_sentences.extend(sentences)

    return {
        "offsetUnit": "unicodeCodePoint",
        "pages": processed_pages,
        "totalSentenceCount": len(all_sentences),
        "sentences": all_sentences,
    }
