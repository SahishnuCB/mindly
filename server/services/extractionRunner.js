const path = require("node:path");
const { spawn } = require("node:child_process");

const {
    getDocumentPath,
} = require("../config/documentStorage");

const PIPELINE_VERSION = "pdf-nlp-v1";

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

function isValidExtraction(data) {
    return (
        data !== null &&
        typeof data === "object" &&
        Number.isInteger(data.pageCount) &&
        data.pageCount >= 1 &&
        data.pageCount <= 300 &&
        Number.isInteger(data.totalCharacterCount) &&
        data.totalCharacterCount >= 1 &&
        data.totalCharacterCount <= 1_000_000 &&
        Array.isArray(data.pages) &&
        data.pages.length === data.pageCount &&
        Array.isArray(data.processedText?.pages) &&
        data.processedText.pages.length === data.pageCount &&
        Array.isArray(data.concepts) &&
        data.concepts.length <= 20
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
            } = result.data;

            resolve({
                pageCount,
                totalCharacterCount,
                pages,
                processedText,
                concepts,
            });
        });
    });
}

module.exports = {
    runExtraction,
    ExtractionRunnerError,
    PIPELINE_VERSION,
};