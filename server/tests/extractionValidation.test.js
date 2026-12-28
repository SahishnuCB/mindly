const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
    isValidExtraction,
} = require("../services/extractionRunner");

function createFixture() {
    const introduction = "Overview \u{1F680}.";
    const quote = "Negative feedback reduces error.";

    const source = `${introduction}\n${quote}`;

    const startOffset = Array.from(introduction).length + 1;
    const endOffset = Array.from(source).length;

    return {
        pageCount: 1,
        totalCharacterCount: endOffset,

        pages: [
            {
                pageNumber: 1,
                text: source,
                characterCount: endOffset,
            },
        ],

        processedText: {
            offsetUnit: "unicodeCodePoint",
            totalSentenceCount: 2,
            sentences: [introduction, quote],

            pages: [
                {
                    pageNumber: 1,
                    text: `${introduction} ${quote}`,
                    sentenceCount: 2,
                    sentences: [introduction, quote],

                    sentenceSpans: [
                        {
                            startOffset: 0,
                            endOffset: startOffset - 1,
                        },
                        {
                            startOffset,
                            endOffset,
                        },
                    ],
                },
            ],
        },

        relationships: [],

        concepts: [
            {
                id: "concept-1",
                name: "negative feedback",
                frequency: 1,
                pages: [1],

                evidence: [
                    {
                        pageNumber: 1,
                        startOffset,
                        endOffset,
                        quote,
                    },
                ],
            },
        ],
    };
}

test("Accepts valid Unicode source evidence", () => {
    assert.equal(
        isValidExtraction(createFixture()),
        true
    );
});

test("Rejects altered source quotations", () => {
    const fixture = createFixture();

    fixture.concepts[0].evidence[0].quote =
        "Negative feedback increases error.";

    assert.equal(isValidExtraction(fixture), false);
});

test("Rejects nonexistent source pages", () => {
    const fixture = createFixture();

    fixture.concepts[0].evidence[0].pageNumber = 999;

    assert.equal(isValidExtraction(fixture), false);
});

test("Rejects incorrect Unicode offsets", () => {
    const fixture = createFixture();

    fixture.concepts[0].evidence[0].startOffset += 1;

    assert.equal(isValidExtraction(fixture), false);
});

test("Rejects evidence outside recognized sentence spans", () => {
    const fixture = createFixture();

    const evidence = fixture.concepts[0].evidence[0];

    evidence.endOffset -= 1;
    evidence.quote = evidence.quote.slice(0, -1);

    assert.equal(isValidExtraction(fixture), false);
});

function createGraphFixture() {
    const fixture = createFixture();

    const source = fixture.concepts[0];

    const target = {
        ...structuredClone(source),
        id: "concept-2",
        name: "error",
    };

    fixture.concepts.push(target);

    fixture.relationships.push({
        id: "relationship-1",
        sourceConceptId: source.id,
        targetConceptId: target.id,
        type: "reduces",
        frequency: 1,
        evidence: structuredClone(source.evidence),
    });

    return fixture;
}

test("Accepts valid graph relationships", () => {
    assert.equal(
        isValidExtraction(createGraphFixture()),
        true
    );
});

test("Rejects dangling relationship references", () => {
    const fixture = createGraphFixture();

    fixture.relationships[0].targetConceptId =
        "concept-999";

    assert.equal(isValidExtraction(fixture), false);
});

test("Rejects self-connections", () => {
    const fixture = createGraphFixture();

    fixture.relationships[0].targetConceptId =
        "concept-1";

    assert.equal(isValidExtraction(fixture), false);
});

test("Rejects unsupported relationship types", () => {
    const fixture = createGraphFixture();

    fixture.relationships[0].type = "unsupported";

    assert.equal(isValidExtraction(fixture), false);
});

test("Rejects duplicate relationships", () => {
    const fixture = createGraphFixture();

    fixture.relationships.push({
        ...structuredClone(fixture.relationships[0]),
        id: "relationship-2",
    });

    assert.equal(isValidExtraction(fixture), false);
});

test("Rejects altered relationship evidence", () => {
    const fixture = createGraphFixture();

    fixture.relationships[0].evidence[0].quote =
        "Negative feedback increases error.";

    assert.equal(isValidExtraction(fixture), false);
});
test("OCR provenance requires a boolean and preserves exact quote validation", () => {
    const data = createFixture();
    data.pages[0].ocr = "true";
    assert.equal(isValidExtraction(data), false);
    data.pages[0].ocr = true;
    assert.equal(isValidExtraction(data), true);
    data.concepts[0].evidence[0].quote = "Wrong OCR text";
    assert.equal(isValidExtraction(data), false);
});
