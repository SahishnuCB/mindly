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