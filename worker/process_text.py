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

    text = text.replace("\n", " ")
    text = re.sub(r"\s+", " ", text)

    return text.strip()


def split_into_sentences(text):

    if not text:
        return []

    sentences = re.split(r"(?<=[.!?])\s+", text)

    return [sentence.strip() for sentence in sentences if sentence.strip()]


def process_pages(pages):

    processed_pages = []
    all_sentences = []

    for page in pages:

        page_text = page.get("text", "")
        cleaned_text = clean_text(page_text)
        sentences = split_into_sentences(cleaned_text)

        processed_page = {
            "pageNumber": page.get("pageNumber"),
            "text": cleaned_text,
            "sentenceCount": len(sentences),
            "sentences": sentences,
        }

        processed_pages.append(processed_page)
        all_sentences.extend(sentences)

    return {
        "pages": processed_pages,
        "totalSentenceCount": len(all_sentences),
        "sentences": all_sentences,
    }
