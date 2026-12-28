const path = require("node:path");
const { spawn } = require("node:child_process");

const {
    getDocumentPath,
} = require("../config/documentStorage");

const PIPELINE_VERSION = "pdf-nlp-v4";

const TIMEOUT_MS = 120_000;
const MAX_STDOUT_BYTES = 16 * 1024 * 1024;
const MAX_STDERR_BYTES = 64 * 1024;

const workerDirectory = path.resolve(
    __dirname,
    "..",
    "..",
    "worker"
);

const pythonExecutable = process.platform === "win32"
    ? path.join(workerDirectory, ".venv", "Scripts", "python.exe")
    : path.join(workerDirectory, ".venv", "bin", "python");

const extractorScript = path.join(
    workerDirectory,
    "run_extractor.py"
);

const permanentErrors = new Set([
    "INVALID_ARGUMENTS",
    "FILE_NOT_FOUND",
    "INVALID_PDF",
    "PDF_PASSWORD_REQUIRED",
    "EMPTY_PDF",
    "PAGE_LIMIT_EXCEEDED",
    "TEXT_LIMIT_EXCEEDED",
    "NO_EXTRACTABLE_TEXT",
    "OCR_UNAVAILABLE",
    "OCR_FAILED",
    "OCR_PAGE_TOO_LARGE",
    "SENTENCE_LIMIT_EXCEEDED",
]);

const retryableErrors = new Set([
    "EXTRACTOR_UNAVAILABLE",
    "EXTRACTION_FAILED",
]);

class ExtractionRunnerError extends Error {
    constructor(code, retryable = false) {
        super(code);

        this.name = "ExtractionRunnerError";
        this.code = code;
        this.retryable = retryable;
    }
}

function createWorkerEnvironment() {
    const env = {
        PYTHONIOENCODING: "utf-8",
        PYTHONUNBUFFERED: "1",
        PYTHONNOUSERSITE: "1",
    };

    const allowedVariables = [
        "PATH",
        "SystemRoot",
        "WINDIR",
        "TEMP",
        "TMP",
        "TMPDIR",
        "HOME",
        "USERPROFILE",
        "LANG",
        "LC_ALL",
    ];

    for (const key of allowedVariables) {
        if (typeof process.env[key] === "string") {
            env[key] = process.env[key];
        }
    }

    return env;
}

function isValidRelationships(relationships, concepts, sources) {
    if (
        !Array.isArray(relationships) ||
        relationships.length > 30
    ) {
        return false;
    }

    const allowedTypes = new Set([
        "uses",
        "requires",
        "contains",
        "reduces",
        "produces",
        "manages",
        "regulates",
        "defines",
        "describes",
    ]);

    const conceptsById = new Map();
    const relationshipIds = new Set();
    const relationshipKeys = new Set();

    for (const concept of concepts) {
        if (
            typeof concept.id !== "string" ||
            !concept.id.trim() ||
            conceptsById.has(concept.id)
        ) {
            return false;
        }

        conceptsById.set(concept.id, concept);
    }

    for (const relationship of relationships) {
        if (
            !relationship ||
            typeof relationship.id !== "string" ||
            !relationship.id.trim() ||
            relationshipIds.has(relationship.id) ||
            !allowedTypes.has(relationship.type) ||
            !Number.isInteger(relationship.frequency) ||
            relationship.frequency < 1 ||
            !Array.isArray(relationship.evidence) ||
            relationship.evidence.length < 1 ||
            relationship.evidence.length > 5 ||
            relationship.evidence.length > relationship.frequency
        ) {
            return false;
        }

        const sourceConcept = conceptsById.get(
            relationship.sourceConceptId
        );

        const targetConcept = conceptsById.get(
            relationship.targetConceptId
        );

        if (
            !sourceConcept ||
            !targetConcept ||
            sourceConcept.id === targetConcept.id ||
            relationship.frequency > sourceConcept.frequency ||
            relationship.frequency > targetConcept.frequency
        ) {
            return false;
        }

        const key = JSON.stringify([
            sourceConcept.id,
            relationship.type,
            targetConcept.id,
        ]);

        if (relationshipKeys.has(key)) {
            return false;
        }

        relationshipIds.add(relationship.id);
        relationshipKeys.add(key);

        const evidenceKeys = new Set();

        for (const item of relationship.evidence) {
            if (!item || typeof item.quote !== "string") {
                return false;
            }

            const source = sources.get(item.pageNumber);

            if (
                !source ||
                !sourceConcept.pages.includes(item.pageNumber) ||
                !targetConcept.pages.includes(item.pageNumber)
            ) {
                return false;
            }

            const { startOffset, endOffset } = item;

            if (
                !Number.isInteger(startOffset) ||
                !Number.isInteger(endOffset) ||
                startOffset < 0 ||
                endOffset <= startOffset ||
                endOffset > source.characters.length ||
                !source.sentenceSpans.has(
                    `${startOffset}:${endOffset}`
                )
            ) {
                return false;
            }

            const evidenceKey =
                `${item.pageNumber}:${startOffset}:${endOffset}`;

            if (evidenceKeys.has(evidenceKey)) {
                return false;
            }

            evidenceKeys.add(evidenceKey);

            const originalQuote = source.characters
                .slice(startOffset, endOffset)
                .join("");

            if (originalQuote !== item.quote) {
                return false;
            }
        }
    }

    return true;
}

function isValidExtraction(data) {
    if (
        !data ||
        typeof data !== "object" ||
        !Number.isInteger(data.pageCount) ||
        data.pageCount < 1 ||
        data.pageCount > 300 ||
        !Number.isInteger(data.totalCharacterCount) ||
        data.totalCharacterCount < 1 ||
        data.totalCharacterCount > 1_000_000 ||
        !Array.isArray(data.pages) ||
        data.pages.length !== data.pageCount ||
        data.processedText?.offsetUnit !== "unicodeCodePoint" ||
        !Array.isArray(data.processedText.pages) ||
        data.processedText.pages.length !== data.pageCount ||
        !Array.isArray(data.concepts) ||
        data.concepts.length > 20
    ) {
        return false;
    }

    const sources = new Map();

    let totalCharacters = 0;

    for (const [index, page] of data.pages.entries()) {
        if (
            !page ||
            page.pageNumber !== index + 1 ||
            typeof page.text !== "string" ||
            (page.ocr !== undefined && typeof page.ocr !== "boolean") ||
            (page.ocr && !page.text.trim())
        ) {
            return false;
        }

        // Python string offsets count Unicode code points.
        const characters = Array.from(page.text);

        if (
            characters.length > 50_000 ||
            page.characterCount !== characters.length
        ) {
            return false;
        }

        totalCharacters += characters.length;

        sources.set(page.pageNumber, {
            characters,
            sentenceSpans: new Set(),
        });
    }

    if (totalCharacters !== data.totalCharacterCount) {
        return false;
    }

    let totalSentences = 0;

    for (
        const [index, page] of
        data.processedText.pages.entries()
    ) {
        if (
            !page ||
            page.pageNumber !== index + 1 ||
            !Array.isArray(page.sentences) ||
            !Array.isArray(page.sentenceSpans) ||
            page.sentences.length !== page.sentenceSpans.length ||
            page.sentenceCount !== page.sentences.length
        ) {
            return false;
        }

        const source = sources.get(page.pageNumber);

        let previousEnd = 0;

        for (const span of page.sentenceSpans) {
            if (
                !span ||
                !Number.isInteger(span.startOffset) ||
                !Number.isInteger(span.endOffset) ||
                span.startOffset < previousEnd ||
                span.endOffset <= span.startOffset ||
                span.endOffset > source.characters.length
            ) {
                return false;
            }

            source.sentenceSpans.add(
                `${span.startOffset}:${span.endOffset}`
            );

            previousEnd = span.endOffset;
        }

        totalSentences += page.sentenceCount;
    }

    if (
        totalSentences > 25_000 ||
        totalSentences !== data.processedText.totalSentenceCount ||
        !Array.isArray(data.processedText.sentences) ||
        data.processedText.sentences.length !== totalSentences
    ) {
        return false;
    }

    for (const concept of data.concepts) {
        if (
            !concept ||
            typeof concept.name !== "string" ||
            concept.name.length < 3 ||
            concept.name.length > 200 ||
            !(/^[a-z0-9]+(?:[ -][a-z0-9]+)*$/).test(concept.name) ||
            !Number.isInteger(concept.frequency) ||
            concept.frequency < 1 ||
            !Array.isArray(concept.pages) ||
            concept.pages.length < 1 ||
            !Array.isArray(concept.evidence) ||
            concept.evidence.length < 1 ||
            concept.evidence.length > 5
        ) {
            return false;
        }

        const conceptPages = new Set(concept.pages);

        for (const pageNumber of conceptPages) {
            if (!sources.has(pageNumber)) {
                return false;
            }
        }

        for (const item of concept.evidence) {
            if (!item || typeof item.quote !== "string") {
                return false;
            }

            const source = sources.get(item.pageNumber);

            if (
                !source ||
                !conceptPages.has(item.pageNumber)
            ) {
                return false;
            }

            const { startOffset, endOffset } = item;

            if (
                !Number.isInteger(startOffset) ||
                !Number.isInteger(endOffset) ||
                startOffset < 0 ||
                endOffset <= startOffset ||
                endOffset > source.characters.length ||
                !source.sentenceSpans.has(
                    `${startOffset}:${endOffset}`
                )
            ) {
                return false;
            }

            const originalQuote = source.characters
                .slice(startOffset, endOffset)
                .join("");

            if (originalQuote !== item.quote) {
                return false;
            }
        }
    }

    return isValidRelationships(
        data.relationships,
        data.concepts,
        sources,
    );
}

async function runExtraction(storageKey) {
    let pdfPath;

    try {
        pdfPath = getDocumentPath(storageKey);
    } catch {
        throw new ExtractionRunnerError("INVALID_STORAGE_KEY");
    }

    return new Promise((resolve, reject) => {
        let child;

        try {
            child = spawn(
                pythonExecutable,
                [extractorScript, pdfPath],
                {
                    cwd: workerDirectory,
                    shell: false,
                    windowsHide: true,
                    env: createWorkerEnvironment(),
                    stdio: ["ignore", "pipe", "pipe"],
                }
            );
        } catch {
            reject(
                new ExtractionRunnerError(
                    "EXTRACTOR_START_FAILED",
                    true
                )
            );

            return;
        }

        let chunks = [];
        let stdoutBytes = 0;
        let stderrBytes = 0;
        let failure = null;

        function stop(code) {
            if (failure) {
                return;
            }

            failure = new ExtractionRunnerError(code);
            chunks = [];

            try {
                child.kill("SIGKILL");
            } catch {
                // Wait for the process lifecycle to finish.
            }
        }

        const timer = setTimeout(() => {
            stop("EXTRACTION_TIMEOUT");
        }, TIMEOUT_MS);

        child.stdout.on("data", (chunk) => {
            if (failure) {
                return;
            }

            stdoutBytes += chunk.length;

            if (stdoutBytes > MAX_STDOUT_BYTES) {
                stop("EXTRACTOR_OUTPUT_LIMIT");
                return;
            }

            chunks.push(chunk);
        });

        child.stderr.on("data", (chunk) => {
            if (failure) {
                return;
            }

            stderrBytes += chunk.length;

            if (stderrBytes > MAX_STDERR_BYTES) {
                stop("EXTRACTOR_DIAGNOSTIC_LIMIT");
            }
        });

        child.on("error", () => {
            failure ??= new ExtractionRunnerError(
                "EXTRACTOR_START_FAILED",
                true
            );
        });

        child.once("close", (exitCode, signal) => {
            clearTimeout(timer);

            if (failure) {
                reject(failure);
                return;
            }

            if (signal) {
                reject(
                    new ExtractionRunnerError(
                        "EXTRACTOR_CRASHED",
                        true
                    )
                );
                return;
            }

            let result;

            try {
                result = JSON.parse(
                    Buffer.concat(chunks).toString("utf8")
                );
            } catch {
                reject(
                    new ExtractionRunnerError(
                        "EXTRACTOR_INVALID_OUTPUT",
                        exitCode !== 0
                    )
                );
                return;
            }

            if (exitCode !== 0 && result?.status === "error") {
                const code = result.errorCode;

                if (permanentErrors.has(code)) {
                    reject(new ExtractionRunnerError(code));
                    return;
                }

                if (retryableErrors.has(code)) {
                    reject(new ExtractionRunnerError(code, true));
                    return;
                }
            }

            if (exitCode !== 0) {
                reject(
                    new ExtractionRunnerError(
                        "EXTRACTOR_CRASHED",
                        true
                    )
                );
                return;
            }

            if (
                result?.status !== "success" ||
                !isValidExtraction(result.data)
            ) {
                reject(
                    new ExtractionRunnerError(
                        "EXTRACTOR_INVALID_OUTPUT"
                    )
                );
                return;
            }

            const {
                pageCount,
                totalCharacterCount,
                pages,
                processedText,
                concepts,
                relationships,
            } = result.data;

            resolve({
                pageCount,
                totalCharacterCount,
                pages,
                processedText,
                concepts,
                relationships,
            });
        });
    });
}

module.exports = {
    createWorkerEnvironment,
    runExtraction,
    ExtractionRunnerError,
    PIPELINE_VERSION,
    isValidExtraction,
};
