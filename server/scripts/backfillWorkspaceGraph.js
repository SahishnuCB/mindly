require("dotenv").config();

const pool = require("../config/database");

const {
    persistDocumentGraph,
} = require("../services/workspaceGraphService");

async function backfillDocument(workspaceId, documentId) {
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
            SELECT e.result, e.pipeline_version
            FROM documents d
            JOIN document_jobs j
                ON j.document_id = d.id
            JOIN document_extractions e
                ON e.document_id = d.id
            WHERE d.workspace_id = $1
            AND d.id = $2
            AND j.status = 'completed'
            FOR UPDATE OF j
            `,
            [workspaceId, documentId],
        );

        if (result.rowCount !== 1) {
            await client.query("ROLLBACK");

            return null;
        }

        const saved = result.rows[0];

        const supportedVersions = new Set([
            "pdf-nlp-v1",
            "pdf-nlp-v2",
            "pdf-nlp-v3",
            "pdf-nlp-v4",
        ]);

        if (!supportedVersions.has(saved.pipeline_version)) {
            throw new Error("Unsupported pipeline version.");
        }

        const graph = await persistDocumentGraph(
            client,
            workspaceId,
            documentId,
            saved.result,
        );

        await client.query("COMMIT");

        return graph;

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

async function main() {
    const localAllowed =
        process.env.MINDLY_RUN_LOCAL_GRAPH_BACKFILL === "1" &&
        process.env.NODE_ENV !== "production" &&
        ["localhost", "127.0.0.1"].includes(process.env.PGHOST);

    if (!localAllowed) {
        throw new Error("Local graph backfill is not enabled.");
    }

    const workspaceId = process.argv[2];

    if (
        !workspaceId ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
            .test(workspaceId)
    ) {
        throw new Error("A valid workspace ID is required.");
    }

    const documents = await pool.query(
        `
        SELECT d.id
        FROM documents d
        JOIN document_jobs j
            ON j.document_id = d.id
        JOIN document_extractions e
            ON e.document_id = d.id
        WHERE d.workspace_id = $1
        AND j.status = 'completed'
        ORDER BY d.created_at, d.id
        `,
        [workspaceId],
    );

    let completed = 0;
    let failed = 0;
    let skipped = 0;

    for (const document of documents.rows) {
        try {
            const graph = await backfillDocument(
                workspaceId,
                document.id,
            );

            if (!graph) {
                skipped++;
                continue;
            }

            completed++;

            console.log(
                `[${document.id}] ` +
                `${graph.concepts} concepts, ` +
                `${graph.relationships} relationships`
            );

        } catch {
            failed++;

            console.error(
                `[${document.id}] Graph backfill failed.`
            );
        }
    }

    console.log({
        completed,
        failed,
        skipped,
    });

    if (failed > 0) {
        process.exitCode = 1;
    }
}

main()
    .catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
