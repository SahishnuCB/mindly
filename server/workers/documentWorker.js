require("dotenv").config();

const { setTimeout: sleep } = require("node:timers/promises");

const pool = require("../config/database");

const {
    claimNextJob,
    completeJob,
    failJob,
    recoverExpiredJobs,
} = require("../services/documentJobService");

const {
    runExtraction,
    ExtractionRunnerError,
    PIPELINE_VERSION,
} = require("../services/extractionRunner");

const POLL_INTERVAL_MS = 1500;
const RECOVERY_INTERVAL_MS = 15_000;
const ERROR_DELAY_MS = 5000;

let stopping = false;
let lastRecoveryAt = 0;

function requestShutdown() {
    stopping = true;

    console.log(
        "Shutdown requested. Finishing the current job..."
    );
}

process.once("SIGINT", requestShutdown);
process.once("SIGTERM", requestShutdown);

async function processJob(job) {
    console.log(
        `[${job.jobId}] Processing — attempt ${job.attemptCount}`
    );

    let extraction;

    try {
        extraction = await runExtraction(job.storageKey);
    } catch (error) {
        const knownError =
            error instanceof ExtractionRunnerError;

        const errorCode = knownError
            ? error.code
            : "EXTRACTION_FAILED";

        const retryable = knownError
            ? error.retryable
            : true;

        try {
            const result = await failJob(
                job.jobId,
                job.leaseToken,
                errorCode,
                retryable
            );

            if (!result) {
                console.log(
                    `[${job.jobId}] Job lease no longer valid.`
                );

                return;
            }

            console.log(
                `[${job.jobId}] Extraction failed: ${errorCode}`
            );
        } catch {
            console.error(
                `[${job.jobId}] Could not record failure. Awaiting lease recovery.`
            );
        }

        return;
    }

    try {
        const completed = await completeJob(
            job.jobId,
            job.leaseToken,
            PIPELINE_VERSION,
            extraction
        );

        if (!completed) {
            console.log(
                `[${job.jobId}] Lease expired. Result discarded.`
            );

            return;
        }

        console.log(
            `[${job.jobId}] Completed — ` +
            `${extraction.pageCount} pages, ` +
            `${extraction.concepts.length} concepts`
        );
    } catch {
        console.error(
            `[${job.jobId}] Could not confirm completion. Awaiting lease recovery.`
        );
    }
}

async function startWorker() {
    console.log("Mindly document worker started.");
    console.log("Waiting for queued documents...");

    while (!stopping) {
        try {
            if (
                Date.now() - lastRecoveryAt >=
                RECOVERY_INTERVAL_MS
            ) {
                await recoverExpiredJobs();

                lastRecoveryAt = Date.now();
            }

            if (stopping) {
                break;
            }

            const job = await claimNextJob();

            if (!job) {
                await sleep(POLL_INTERVAL_MS);
                continue;
            }

            await processJob(job);

        } catch {
            console.error(
                "Worker operation failed. Retrying shortly."
            );

            if (!stopping) {
                await sleep(ERROR_DELAY_MS);
            }
        }
    }
}

async function main() {
    try {
        await startWorker();
    } finally {
        await pool.end();

        console.log("Mindly document worker stopped.");
    }
}

main().catch(() => {
    console.error("Document worker terminated unexpectedly.");

    process.exitCode = 1;
});