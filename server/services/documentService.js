const pool = require("../config/database");


const MAX_DOCUMENTS_PER_USER = 100;

const MAX_STORAGE_PER_USER =
    250 * 1024 * 1024;


async function createDocument(
    ownerId,
    workspaceId,
    data,
) {
    const client = await pool.connect();

    let discardClient = false;

    try {
        await client.query("BEGIN");

        // Serialize document registration per account
        // so concurrent requests respect storage quotas.

        const account = await client.query(
            `
            SELECT id
            FROM users
            WHERE id = $1
              AND email_verified_at IS NOT NULL
            FOR UPDATE
            `,
            [ownerId],
        );

        if (account.rowCount !== 1) {
            await client.query("ROLLBACK");

            return { outcome: "not_found" };
        }


        // Check workspace ownership again before
        // persisting any document metadata.

        const workspace = await client.query(
            `
            SELECT id
            FROM workspaces
            WHERE id = $1
              AND owner_id = $2
            FOR UPDATE
            `,
            [workspaceId, ownerId],
        );

        if (workspace.rowCount !== 1) {
            await client.query("ROLLBACK");

            return { outcome: "not_found" };
        }


        // Check for duplicate file contents.

        const duplicate = await client.query(
            `
            SELECT id
            FROM documents
            WHERE workspace_id = $1
              AND content_sha256 = $2
            `,
            [
                workspaceId,
                data.contentHash,
            ],
        );

        if (duplicate.rowCount > 0) {
            await client.query("ROLLBACK");

            return { outcome: "duplicate" };
        }


        // Check the account's total storage usage.

        const usage = await client.query(
            `
            SELECT
                COUNT(*) AS document_count,
                COALESCE(
                    SUM(d.size_bytes),
                    0
                ) AS total_bytes
            FROM documents d
            JOIN workspaces w
                ON w.id = d.workspace_id
            WHERE w.owner_id = $1
            `,
            [ownerId],
        );

        const documentCount = Number(
            usage.rows[0].document_count
        );

        const totalBytes = Number(
            usage.rows[0].total_bytes
        );

        if (
            documentCount >= MAX_DOCUMENTS_PER_USER ||
            totalBytes + data.sizeBytes >
                MAX_STORAGE_PER_USER
        ) {
            await client.query("ROLLBACK");

            return { outcome: "quota_exceeded" };
        }


        // Register the document.

        const documentResult = await client.query(
            `
            INSERT INTO documents (
                workspace_id,
                original_name,
                storage_key,
                size_bytes,
                content_sha256
            )
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (
                workspace_id,
                content_sha256
            )
            DO NOTHING
            RETURNING
                id,
                workspace_id AS "workspaceId",
                original_name AS "originalName",
                size_bytes AS "sizeBytes",
                created_at AS "createdAt"
            `,
            [
                workspaceId,
                data.originalName,
                data.storageKey,
                data.sizeBytes,
                data.contentHash,
            ],
        );

        if (documentResult.rowCount !== 1) {
            await client.query("ROLLBACK");

            return { outcome: "duplicate" };
        }

        const document = documentResult.rows[0];


        // Queue the processing job in the same transaction.

        const jobResult = await client.query(
            `
            INSERT INTO document_jobs (
                document_id
            )
            VALUES ($1)
            RETURNING
                id,
                status,
                attempt_count AS "attemptCount",
                error_code AS "errorCode",
                updated_at AS "updatedAt"
            `,
            [document.id],
        );


        // Move this workspace to the top of the
        // recently updated workspace list.

        await client.query(
            `
            UPDATE workspaces
            SET updated_at = clock_timestamp()
            WHERE id = $1
              AND owner_id = $2
            `,
            [workspaceId, ownerId],
        );


        await client.query("COMMIT");

        return {
            outcome: "created",

            document: {
                ...document,
                job: jobResult.rows[0],
            },
        };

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


async function isStorageKeyReferenced(storageKey) {
    const result = await pool.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM documents
            WHERE storage_key = $1
        ) AS referenced
        `,
        [storageKey],
    );

    return result.rows[0].referenced;
}

const DOCUMENT_FIELDS = `
    d.id,
    d.workspace_id AS "workspaceId",
    d.original_name AS "originalName",
    d.size_bytes AS "sizeBytes",
    d.created_at AS "createdAt",

    j.id AS "jobId",
    j.status AS "jobStatus",
    j.attempt_count AS "attemptCount",
    j.error_code AS "errorCode",
    j.updated_at AS "jobUpdatedAt"
`;


function formatDocument(row) {
    return {
        id: row.id,
        workspaceId: row.workspaceId,
        originalName: row.originalName,
        sizeBytes: row.sizeBytes,
        createdAt: row.createdAt,

        job: {
            id: row.jobId,
            status: row.jobStatus,
            attemptCount: row.attemptCount,
            errorCode: row.errorCode,
            updatedAt: row.jobUpdatedAt,
        },
    };
}


async function listDocuments(
    ownerId,
    workspaceId,
    options,
) {
    const { limit, offset } = options;

    const result = await pool.query(
        `
        SELECT ${DOCUMENT_FIELDS}
        FROM documents d

        JOIN workspaces w
            ON w.id = d.workspace_id

        JOIN document_jobs j
            ON j.document_id = d.id

        WHERE w.id = $1
        AND w.owner_id = $2

        ORDER BY d.created_at DESC, d.id ASC

        LIMIT $3
        OFFSET $4
        `,
        [
            workspaceId,
            ownerId,
            limit + 1,
            offset,
        ],
    );

    return {
        documents: result.rows
            .slice(0, limit)
            .map(formatDocument),

        pagination: {
            limit,
            offset,
            hasMore: result.rows.length > limit,
        },
    };
}


async function getDocument(
    ownerId,
    workspaceId,
    documentId,
) {
    const result = await pool.query(
        `
        SELECT ${DOCUMENT_FIELDS}
        FROM documents d

        JOIN workspaces w
            ON w.id = d.workspace_id

        JOIN document_jobs j
            ON j.document_id = d.id

        WHERE d.id = $1
        AND w.id = $2
        AND w.owner_id = $3
        `,
        [
            documentId,
            workspaceId,
            ownerId,
        ],
    );

    if (result.rowCount !== 1) {
        return null;
    }

    return formatDocument(result.rows[0]);
}

async function getDocumentExtraction(
    ownerId,
    workspaceId,
    documentId,
) {
    const result = await pool.query(
        `
        SELECT
            d.id AS "documentId",
            j.status AS "jobStatus",
            j.error_code AS "errorCode",
            e.pipeline_version AS "pipelineVersion",
            e.extracted_at AS "extractedAt",
            e.result
        FROM documents d

        JOIN workspaces w
            ON w.id = d.workspace_id

        JOIN document_jobs j
            ON j.document_id = d.id

        LEFT JOIN document_extractions e
            ON e.document_id = d.id
            AND j.status = 'completed'

        WHERE d.id = $1
        AND w.id = $2
        AND w.owner_id = $3
        `,
        [
            documentId,
            workspaceId,
            ownerId,
        ],
    );

    return result.rows[0] ?? null;
}

module.exports = {
    createDocument,
    isStorageKeyReferenced,
    listDocuments,
    getDocument,
    getDocumentExtraction,
};