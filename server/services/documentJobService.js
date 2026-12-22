const pool = require("../config/database");

const {
    persistDocumentGraph,
} = require("./workspaceGraphService");

const LEASE_SECONDS = 180;


async function claimNextJob() {
    const result = await pool.query(
        `
        WITH next_job AS (
            SELECT id
            FROM document_jobs
            WHERE status = 'queued'
                AND available_at <= clock_timestamp()
                AND attempt_count < 3
            ORDER BY available_at, created_at, id
            LIMIT 1
            FOR UPDATE SKIP LOCKED
        )
        UPDATE document_jobs j
        SET
            status = 'processing',
            attempt_count = j.attempt_count + 1,
            started_at = clock_timestamp(),
            finished_at = NULL,
            lease_token = gen_random_uuid(),
            lease_expires_at =
                clock_timestamp() +
                ($1::integer * INTERVAL '1 second'),
            error_code = NULL,
            updated_at = clock_timestamp()
        FROM next_job n, documents d
        WHERE j.id = n.id
            AND d.id = j.document_id
        RETURNING
            j.id AS "jobId",
            j.document_id AS "documentId",
            j.attempt_count AS "attemptCount",
            j.lease_token AS "leaseToken",
            j.lease_expires_at AS "leaseExpiresAt",
            d.storage_key AS "storageKey"
        `,
        [LEASE_SECONDS],
    );

    return result.rows[0] ?? null;
}


async function completeJob(
    jobId,
    leaseToken,
    pipelineVersion,
    extraction,
) {
    const client = await pool.connect();

    let discardClient = false;

    try {
        await client.query("BEGIN");

        await client.query(
            "SET LOCAL lock_timeout = '10s'"
        );

        await client.query(
            "SET LOCAL statement_timeout = '30s'"
        );

        const result = await client.query(
            `
            WITH completed_job AS (
                UPDATE document_jobs
                SET
                    status = 'completed',
                    finished_at = clock_timestamp(),
                    lease_token = NULL,
                    lease_expires_at = NULL,
                    error_code = NULL,
                    updated_at = clock_timestamp()
                WHERE id = $1
                    AND status = 'processing'
                    AND lease_token = $2
                    AND lease_expires_at > clock_timestamp()
                RETURNING document_id
            ),
            saved_extraction AS (
                INSERT INTO document_extractions (
                    document_id,
                    pipeline_version,
                    result
                )
                SELECT
                    document_id,
                    $3,
                    $4::jsonb
                FROM completed_job
                WHERE TRUE
                ON CONFLICT (document_id)
                DO UPDATE SET
                    pipeline_version =
                        EXCLUDED.pipeline_version,
                    result = EXCLUDED.result,
                    extracted_at = clock_timestamp()
                RETURNING document_id
            )
            SELECT
                d.id AS "documentId",
                d.workspace_id AS "workspaceId"
            FROM saved_extraction e
            JOIN documents d
                ON d.id = e.document_id
            `,
            [
                jobId,
                leaseToken,
                pipelineVersion,
                JSON.stringify(extraction),
            ],
        );

        if (result.rowCount !== 1) {
            await client.query("ROLLBACK");

            return false;
        }

        const {
            workspaceId,
            documentId,
        } = result.rows[0];

        await persistDocumentGraph(
            client,
            workspaceId,
            documentId,
            extraction,
        );

        await client.query("COMMIT");

        return true;

    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch {
            discardClient = true;
        }

        throw error;

    } finally {
        client.release(discardClient);
    }
}


async function failJob(
    jobId,
    leaseToken,
    errorCode,
    retryable,
) {
    const result = await pool.query(
        `
        UPDATE document_jobs
        SET
            status = CASE
                WHEN $4::boolean AND attempt_count < 3
                    THEN 'queued'
                ELSE 'failed'
            END,

            available_at = CASE
                WHEN $4::boolean AND attempt_count < 3
                    THEN clock_timestamp() +
                        make_interval(
                            secs => attempt_count * 15
                        )
                ELSE available_at
            END,

            finished_at = CASE
                WHEN $4::boolean AND attempt_count < 3
                    THEN NULL
                ELSE clock_timestamp()
            END,

            lease_token = NULL,
            lease_expires_at = NULL,
            error_code = $3,
            updated_at = clock_timestamp()

        WHERE id = $1
            AND status = 'processing'
            AND lease_token = $2
            AND lease_expires_at > clock_timestamp()

        RETURNING status
        `,
        [
            jobId,
            leaseToken,
            errorCode,
            retryable,
        ],
    );

    return result.rows[0]?.status ?? null;
}


async function recoverExpiredJobs() {
    const result = await pool.query(
        `
        UPDATE document_jobs
        SET
            status = CASE
                WHEN attempt_count < 3
                    THEN 'queued'
                ELSE 'failed'
            END,

            available_at = CASE
                WHEN attempt_count < 3
                    THEN clock_timestamp() +
                        make_interval(
                            secs => attempt_count * 15
                        )
                ELSE available_at
            END,

            finished_at = CASE
                WHEN attempt_count < 3
                    THEN NULL
                ELSE clock_timestamp()
            END,

            lease_token = NULL,
            lease_expires_at = NULL,
            error_code = 'JOB_LEASE_EXPIRED',
            updated_at = clock_timestamp()

        WHERE status = 'processing'
            AND lease_expires_at <= clock_timestamp()
        `,
    );

    return result.rowCount;
}


module.exports = {
    claimNextJob,
    completeJob,
    failJob,
    recoverExpiredJobs,
};