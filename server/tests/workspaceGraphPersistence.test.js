const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");

const pool = require("../config/database");

const {
    completeJob,
} = require("../services/documentJobService");

const localTestAllowed =
    process.env.MINDLY_RUN_LOCAL_DB_TESTS === "1" &&
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1"].includes(process.env.PGHOST);


function createExtraction(
    sourceName = "database engine",
    relationshipType = "uses",
) {
    const targetName = "index";

    const quote =
        `${sourceName} ${relationshipType} ${targetName}.`;

    const evidence = [
        {
            pageNumber: 1,
            startOffset: 0,
            endOffset: quote.length,
            quote,
        },
    ];

    return {
        pageCount: 1,
        totalCharacterCount: quote.length,

        pages: [
            {
                pageNumber: 1,
                text: quote,
                characterCount: quote.length,
            },
        ],

        concepts: [
            {
                id: "concept-1",
                name: sourceName,
                frequency: 1,
                pages: [1],
                evidence,
            },
            {
                id: "concept-2",
                name: targetName,
                frequency: 1,
                pages: [1],
                evidence,
            },
        ],

        relationships: [
            {
                id: "relationship-1",
                sourceConceptId: "concept-1",
                targetConceptId: "concept-2",
                type: relationshipType,
                frequency: 1,
                evidence,
            },
        ],
    };
}


async function createProcessingDocument(workspaceId) {
    const document = await pool.query(
        `
        INSERT INTO documents (
            workspace_id,
            original_name,
            storage_key,
            size_bytes,
            content_sha256
        )
        VALUES ($1, $2, $3, 1, $4)
        RETURNING id
        `,
        [
            workspaceId,
            "Database Test.pdf",
            randomUUID(),
            randomBytes(32),
        ],
    );

    const documentId = document.rows[0].id;
    const leaseToken = randomUUID();

    const job = await pool.query(
        `
        INSERT INTO document_jobs (
            document_id,
            status,
            attempt_count,
            started_at,
            lease_token,
            lease_expires_at
        )
        VALUES (
            $1,
            'processing',
            1,
            NOW(),
            $2,
            NOW() + INTERVAL '3 minutes'
        )
        RETURNING id
        `,
        [documentId, leaseToken],
    );

    return {
        documentId,
        jobId: job.rows[0].id,
        leaseToken,
    };
}


async function readConcepts(workspaceId) {
    const result = await pool.query(
        `
        SELECT
            c.id,
            c.canonical_name,
            COUNT(s.document_id)::integer AS documents,
            SUM(s.frequency)::integer AS frequency
        FROM workspace_concepts c
        JOIN document_concept_sources s
            ON s.workspace_id = c.workspace_id
            AND s.concept_id = c.id
        WHERE c.workspace_id = $1
        GROUP BY c.id, c.canonical_name
        ORDER BY c.canonical_name
        `,
        [workspaceId],
    );

    return result.rows;
}


async function verifyGraphApi({
    userIds,
    idA,
    idB,
    conceptId,
    relationshipId,
}) {
    const { once } = require("node:events");
    const app = require("../app");

    const {
        generateSessionToken,
    } = require("../utils/sessionToken");

    const {
        SESSION_COOKIE_NAME,
    } = require("../config/sessionCookie");

    const sessionA = generateSessionToken();
    const sessionB = generateSessionToken();

    await pool.query(
        `
        INSERT INTO user_sessions (token_hash, user_id)
        VALUES ($1, $2), ($3, $4)
        `,
        [
            sessionA.tokenHash,
            userIds[0],
            sessionB.tokenHash,
            userIds[1],
        ],
    );

    const server = app.listen(0, "127.0.0.1");

    try {
        await once(server, "listening");

        const base =
            `http://127.0.0.1:${server.address().port}`;

        async function request(route, session) {
            const headers = {};

            if (session) {
                headers.Cookie =
                    `${SESSION_COOKIE_NAME}=${session.token}`;
            }

            const response = await fetch(
                `${base}${route}`,
                { headers },
            );

            return {
                status: response.status,
                data: await response.json(),
                cacheControl:
                    response.headers.get("cache-control"),
            };
        }

        const graphA = `/api/workspaces/${idA}/graph`;
        const graphB = `/api/workspaces/${idB}/graph`;

        const conceptPath =
            `/concepts/${conceptId}/sources`;

        const relationshipPath =
            `/relationships/${relationshipId}/sources`;

        // Owner can retrieve the graph.

        const graph = await request(graphA, sessionA);

        assert.equal(graph.status, 200);
        assert.equal(graph.data.graph.nodes.length, 2);
        assert.equal(graph.data.graph.edges.length, 1);
        assert.equal(graph.cacheControl, "no-store");

        // Owner can retrieve paginated concept evidence.

        const firstPage = await request(
            `${graphA}${conceptPath}?limit=1`,
            sessionA,
        );

        assert.equal(firstPage.status, 200);
        assert.equal(firstPage.data.sources.length, 1);
        assert.equal(
            firstPage.data.pagination.hasMore,
            true,
        );

        const secondPage = await request(
            `${graphA}${conceptPath}?limit=1&offset=1`,
            sessionA,
        );

        assert.equal(secondPage.status, 200);
        assert.equal(secondPage.data.sources.length, 1);
        assert.equal(
            secondPage.data.pagination.hasMore,
            false,
        );

        assert.notEqual(
            firstPage.data.sources[0].documentId,
            secondPage.data.sources[0].documentId,
        );

        // Owner can retrieve relationship evidence.

        const relationship = await request(
            `${graphA}${relationshipPath}`,
            sessionA,
        );

        assert.equal(relationship.status, 200);
        assert.equal(relationship.data.sources.length, 2);

        // Reject every cross-account graph request.

        for (const path of [
            graphA,
            `${graphA}${conceptPath}`,
            `${graphA}${relationshipPath}`,
            `${graphB}${conceptPath}`,
            `${graphB}${relationshipPath}`,
        ]) {
            const response = await request(path, sessionB);

            assert.equal(response.status, 404);
            assert.equal(response.data.sources, undefined);
        }

        // Unauthenticated requests must fail.

        for (const path of [
            graphA,
            `${graphA}${conceptPath}`,
            `${graphA}${relationshipPath}`,
        ]) {
            const response = await request(path);

            assert.equal(response.status, 401);
        }

        // Reject invalid pagination and malformed IDs.

        const invalidLimit = await request(
            `${graphA}${conceptPath}?limit=11`,
            sessionA,
        );

        assert.equal(invalidLimit.status, 400);

        const invalidId = await request(
            `${graphA}/concepts/invalid-id/sources`,
            sessionA,
        );

        assert.equal(invalidId.status, 400);

    } finally {
        if (server.listening) {
            await new Promise((resolve, reject) => {
                server.close(error => {
                    error ? reject(error) : resolve();
                });
            });
        }
    }
}


test(
    "Workspace graph merges documents, isolates workspaces and rolls back failures",
    { skip: !localTestAllowed },

    async () => {
        const fixture = await pool.query(
            `
            INSERT INTO users (
                name,
                email,
                email_verified_at
            )
            VALUES
                ('Graph Test A', $1, NOW()),
                ('Graph Test B', $2, NOW())
            RETURNING id
            `,
            [
                `graph-a-${randomUUID()}@example.test`,
                `graph-b-${randomUUID()}@example.test`,
            ],
        );

        const userIds = fixture.rows.map(row => row.id);

        try {
            const workspaceA = await pool.query(
                `
                INSERT INTO workspaces (owner_id, name)
                VALUES ($1, 'Graph Test A')
                RETURNING id
                `,
                [userIds[0]],
            );

            const workspaceB = await pool.query(
                `
                INSERT INTO workspaces (owner_id, name)
                VALUES ($1, 'Graph Test B')
                RETURNING id
                `,
                [userIds[1]],
            );

            const idA = workspaceA.rows[0].id;
            const idB = workspaceB.rows[0].id;

            const documentA = await createProcessingDocument(idA);
            const documentB = await createProcessingDocument(idA);
            const documentC = await createProcessingDocument(idB);

            const extraction = createExtraction();

            // Invalid lease cannot complete a job.

            assert.equal(
                await completeJob(
                    documentA.jobId,
                    randomUUID(),
                    "pdf-nlp-v3",
                    extraction,
                ),
                false,
            );

            // Complete the first document.

            assert.equal(
                await completeJob(
                    documentA.jobId,
                    documentA.leaseToken,
                    "pdf-nlp-v3",
                    extraction,
                ),
                true,
            );

            const initialConcepts = await readConcepts(idA);

            assert.equal(initialConcepts.length, 2);

            // Complete another document in the same workspace.

            assert.equal(
                await completeJob(
                    documentB.jobId,
                    documentB.leaseToken,
                    "pdf-nlp-v3",
                    extraction,
                ),
                true,
            );

            const merged = await readConcepts(idA);

            assert.equal(merged.length, 2);

            assert.deepEqual(
                merged.map(row => row.id),
                initialConcepts.map(row => row.id),
            );

            for (const row of merged) {
                assert.equal(row.documents, 2);
                assert.equal(row.frequency, 2);
            }

            const edges = await pool.query(
                `
                SELECT
                    r.id,
                    COUNT(s.document_id)::integer AS documents,
                    SUM(s.frequency)::integer AS frequency
                FROM workspace_relationships r
                JOIN document_relationship_sources s
                    ON s.workspace_id = r.workspace_id
                    AND s.relationship_id = r.id
                WHERE r.workspace_id = $1
                GROUP BY r.id
                `,
                [idA],
            );

            assert.equal(edges.rowCount, 1);
            assert.equal(edges.rows[0].documents, 2);
            assert.equal(edges.rows[0].frequency, 2);

            // Reusing the consumed lease must not double-count.

            assert.equal(
                await completeJob(
                    documentB.jobId,
                    documentB.leaseToken,
                    "pdf-nlp-v3",
                    extraction,
                ),
                false,
            );

            assert.deepEqual(
                await readConcepts(idA),
                merged,
            );

            // Matching names in another workspace get different IDs.

            assert.equal(
                await completeJob(
                    documentC.jobId,
                    documentC.leaseToken,
                    "pdf-nlp-v3",
                    extraction,
                ),
                true,
            );

            const separate = await readConcepts(idB);

            assert.equal(separate.length, 2);

            const existingIds = new Set(
                merged.map(row => row.id)
            );

            for (const row of separate) {
                assert.equal(existingIds.has(row.id), false);
                assert.equal(row.documents, 1);
            }

            // Force graph persistence to fail after saving the extraction.

            const invalidDocument =
                await createProcessingDocument(idA);

            await assert.rejects(
                completeJob(
                    invalidDocument.jobId,
                    invalidDocument.leaseToken,
                    "pdf-nlp-v3",
                    createExtraction(
                        "rollback concept",
                        "unsupported"
                    ),
                ),
                error => error.code === "23514",
            );

            // Verify the entire completion transaction rolled back.

            const rollback = await pool.query(
                `
                SELECT
                    j.status,
                    EXISTS (
                        SELECT 1
                        FROM document_extractions e
                        WHERE e.document_id = j.document_id
                    ) AS has_extraction
                FROM document_jobs j
                WHERE j.id = $1
                `,
                [invalidDocument.jobId],
            );

            assert.equal(
                rollback.rows[0].status,
                "processing",
            );

            assert.equal(
                rollback.rows[0].has_extraction,
                false,
            );

            const leakedConcept = await pool.query(
                `
                SELECT id
                FROM workspace_concepts
                WHERE workspace_id = $1
                AND canonical_name = 'rollback concept'
                `,
                [idA],
            );

            assert.equal(leakedConcept.rowCount, 0);

            assert.deepEqual(
                await readConcepts(idA),
                merged,
            );

            assert.deepEqual(
                await readConcepts(idA),
                merged,
            );

            await verifyGraphApi({
                userIds,
                idA,
                idB,
                conceptId: merged[0].id,
                relationshipId: edges.rows[0].id,
            });

            const { remove } = require("../services/libraryService");
            await remove(userIds[0], idA, documentB.documentId);
            assert.deepEqual(await readConcepts(idA), initialConcepts);
            const remaining = await pool.query(
                "SELECT relationship_id FROM document_relationship_sources WHERE workspace_id=$1", [idA]);
            assert.deepEqual(remaining.rows, [{ relationship_id: edges.rows[0].id }]);
            await remove(userIds[0], idA, documentA.documentId);
            for (const table of ["workspace_relationships", "workspace_concepts"]) {
                assert.equal((await pool.query("SELECT id FROM " + table + " WHERE workspace_id=$1", [idA])).rowCount, 0);
            }
            assert.deepEqual(await readConcepts(idB), separate);

        } finally {
            await pool.query(
                `
                DELETE FROM documents d
                USING workspaces w
                WHERE d.workspace_id = w.id
                AND w.owner_id = ANY($1::uuid[])
                `,
                [userIds],
            );

            await pool.query(
                `
                DELETE FROM users
                WHERE id = ANY($1::uuid[])
                `,
                [userIds],
            );
        }
    },
);

after(async () => {
    await pool.end();
});
