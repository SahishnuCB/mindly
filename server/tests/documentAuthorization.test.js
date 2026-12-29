const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const fs = require("node:fs/promises");

const pool = require("../config/database");

const {
    hashPassword,
    initializePasswordVerification,
} = require("../utils/password");

const {
    documentStorageDirectory,
    removeDocumentFile,
} = require("../config/documentStorage");

const localTestAllowed =
    /^-c search_path=test_[a-f0-9]{32}$/.test(process.env.PGOPTIONS || "") &&
    process.env.MINDLY_RUN_LOCAL_DB_TESTS === "1" &&
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1"].includes(process.env.PGHOST);


function createTestPdf() {
    const stream =
        "BT /F1 12 Tf 20 100 Td (Mindly private fixture) Tj ET\n";

    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
    ];

    let pdf = "%PDF-1.4\n";
    const offsets = [];

    objects.forEach((object, index) => {
        offsets.push(Buffer.byteLength(pdf));

        pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });

    const xref = Buffer.byteLength(pdf);

    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += "0000000000 65535 f \n";

    for (const offset of offsets) {
        pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    }

    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
    pdf += `startxref\n${xref}\n%%EOF\n`;

    return Buffer.from(pdf);
}


test(
    "Document API enforces ownership, validation and extraction privacy",
    { skip: !localTestAllowed },

    async () => {
        const app = require("../app");
        const { frontendOrigin } = require("../config/frontend");

        await initializePasswordVerification();

        const password = "Mindly-Document-Test-123!";
        const passwordHash = await hashPassword(password);

        const emailA = `document-a-${randomUUID()}@example.test`;
        const emailB = `document-b-${randomUUID()}@example.test`;

        const fixture = await pool.query(
            `
            INSERT INTO users (
                name,
                email,
                password_hash,
                email_verified_at
            )
            VALUES
                ('Document User A', $1, $3, NOW()),
                ('Document User B', $2, $3, NOW())
            RETURNING id
            `,
            [emailA, emailB, passwordHash],
        );

        const userIds = fixture.rows.map(user => user.id);

        let server;

        try {
            server = app.listen(0, "127.0.0.1");

            await once(server, "listening");

            const base =
                `http://127.0.0.1:${server.address().port}`;

            async function request(
                route,
                {
                    method = "GET",
                    cookie,
                    json,
                    multipart,
                    origin = frontendOrigin,
                } = {},
            ) {
                const headers = { Origin: origin };

                if (cookie) {
                    headers.Cookie = cookie;
                }

                if (json !== undefined) {
                    headers["Content-Type"] = "application/json";
                }

                const response = await fetch(`${base}${route}`, {
                    method,
                    headers,
                    body: multipart ??
                        (json === undefined
                            ? undefined
                            : JSON.stringify(json)),
                });

                return {
                    status: response.status,
                    data: await response.json(),
                    cookie: response.headers
                        .get("set-cookie")
                        ?.split(";")[0],
                };
            }

            const pdf = createTestPdf();

            function makeUpload(content = pdf) {
                const form = new FormData();

                form.append(
                    "pdf",
                    new Blob(
                        [content],
                        { type: "application/pdf" }
                    ),
                    "fixture.pdf",
                );

                return form;
            }

            async function storedFiles() {
                return (await fs.readdir(documentStorageDirectory))
                    .sort();
            }

            // Authenticate two independent users.

            const loginA = await request("/api/auth/login", {
                method: "POST",
                json: { email: emailA, password },
            });

            const loginB = await request("/api/auth/login", {
                method: "POST",
                json: { email: emailB, password },
            });

            assert.equal(loginA.status, 200);
            assert.equal(loginB.status, 200);

            assert.ok(loginA.cookie);
            assert.ok(loginB.cookie);


            // Create independent workspaces.

            const workspaceA = await request("/api/workspaces", {
                method: "POST",
                cookie: loginA.cookie,
                json: {
                    name: "Private Documents A",
                    description: "Test fixture.",
                },
            });

            const workspaceB = await request("/api/workspaces", {
                method: "POST",
                cookie: loginB.cookie,
                json: {
                    name: "Private Documents B",
                    description: "Test fixture.",
                },
            });

            assert.equal(workspaceA.status, 201);
            assert.equal(workspaceB.status, 201);

            const documentsA =
                `/api/workspaces/${workspaceA.data.workspace.id}/documents`;

            const documentsB =
                `/api/workspaces/${workspaceB.data.workspace.id}/documents`;

            const initialFiles = await storedFiles();


            // Reject unauthorized uploads before storage.

            const anonymousUpload = await request(documentsA, {
                method: "POST",
                multipart: makeUpload(),
            });

            assert.equal(anonymousUpload.status, 401);

            const foreignUpload = await request(documentsA, {
                method: "POST",
                cookie: loginB.cookie,
                multipart: makeUpload(),
            });

            assert.equal(foreignUpload.status, 404);

            const crossOriginUpload = await request(documentsA, {
                method: "POST",
                cookie: loginA.cookie,
                origin: "https://untrusted.example",
                multipart: makeUpload(),
            });

            assert.equal(crossOriginUpload.status, 403);

            assert.deepEqual(await storedFiles(), initialFiles);


            // Reject fake PDF content.

            const invalidUpload = await request(documentsA, {
                method: "POST",
                cookie: loginA.cookie,
                multipart: makeUpload(Buffer.from("Not a PDF")),
            });

            assert.equal(invalidUpload.status, 400);
            assert.deepEqual(await storedFiles(), initialFiles);


            // Accept a valid PDF from its owner.

            const uploaded = await request(documentsA, {
                method: "POST",
                cookie: loginA.cookie,
                multipart: makeUpload(),
            });

            assert.equal(uploaded.status, 202);

            const document = uploaded.data.document;

            assert.equal(document.job.status, "queued");

            const documentPath =
                `${documentsA}/${document.id}`;

            const filesAfterUpload = await storedFiles();

            assert.equal(
                filesAfterUpload.length,
                initialFiles.length + 1,
            );


            // Reject duplicates without leaving an extra file.

            const duplicate = await request(documentsA, {
                method: "POST",
                cookie: loginA.cookie,
                multipart: makeUpload(),
            });

            assert.equal(duplicate.status, 409);

            assert.deepEqual(
                await storedFiles(),
                filesAfterUpload,
            );


            // Owner access.

            const ownerList = await request(documentsA, {
                cookie: loginA.cookie,
            });

            assert.equal(ownerList.status, 200);
            assert.equal(ownerList.data.documents.length, 1);

            const ownerRead = await request(documentPath, {
                cookie: loginA.cookie,
            });

            assert.equal(ownerRead.status, 200);


            // Queued results must not be available yet.

            const pending = await request(
                `${documentPath}/extraction`,
                { cookie: loginA.cookie },
            );

            assert.equal(pending.status, 409);


            // Insert a deterministic completed extraction fixture.

            const extractionFixture = {
                pageCount: 1,
                totalCharacterCount: 14,
                pages: [
                    {
                        pageNumber: 1,
                        text: "Private lesson",
                        characterCount: 14,
                    },
                ],
                concepts: [
                    {
                        id: "concept-1",
                        name: "private lesson",
                        frequency: 1,
                        pages: [1],
                    },
                ],
            };

            const saved = await pool.query(
                `
                WITH completed AS (
                    UPDATE document_jobs
                    SET
                        status = 'completed',
                        attempt_count = 1,
                        started_at = NOW(),
                        finished_at = NOW(),
                        updated_at = NOW()
                    WHERE document_id = $1
                    AND status = 'queued'
                    RETURNING document_id
                )
                INSERT INTO document_extractions (
                    document_id,
                    pipeline_version,
                    result
                )
                SELECT document_id, $2, $3::jsonb
                FROM completed
                RETURNING document_id
                `,
                [
                    document.id,
                    "test-fixture-v1",
                    JSON.stringify(extractionFixture),
                ],
            );

            assert.equal(saved.rowCount, 1);


            // Owner can retrieve completed extraction data.

            const ownerExtraction = await request(
                `${documentPath}/extraction`,
                { cookie: loginA.cookie },
            );

            assert.equal(ownerExtraction.status, 200);

            assert.deepEqual(
                ownerExtraction.data.extraction.data,
                extractionFixture,
            );


            // Private document data cannot cross account boundaries.

            const foreignList = await request(documentsA, {
                cookie: loginB.cookie,
            });

            assert.equal(foreignList.status, 404);

            const foreignRead = await request(documentPath, {
                cookie: loginB.cookie,
            });

            assert.equal(foreignRead.status, 404);

            const foreignExtraction = await request(
                `${documentPath}/extraction`,
                { cookie: loginB.cookie },
            );

            assert.equal(foreignExtraction.status, 404);

            assert.equal(
                foreignExtraction.data.extraction,
                undefined,
            );


            // A valid document ID cannot be used under another workspace.

            const mismatchedWorkspace = await request(
                `${documentsB}/${document.id}/extraction`,
                { cookie: loginB.cookie },
            );

            assert.equal(mismatchedWorkspace.status, 404);


            // Unauthenticated extraction access is denied.

            const anonymousExtraction = await request(
                `${documentPath}/extraction`,
            );

            assert.equal(anonymousExtraction.status, 401);

            const workspacePath = "/api/workspaces/" + workspaceA.data.workspace.id;
            const owner = (route, method, json) => request(route, { cookie: loginA.cookie, method, json });
            for (const [route, method, json] of [
                [workspacePath, "DELETE"], [documentPath, "DELETE"],
                [documentPath, "PATCH", { name: "Changed" }],
                [documentPath + "/retry", "POST"], [documentPath + "/reprocess", "POST"],
            ]) {
                assert.equal((await request(route, { method, json })).status, 401);
                assert.equal((await request(route, { method, json, cookie: loginB.cookie })).status, 404);
                assert.equal((await request(route, { method, json, cookie: loginA.cookie,
                    origin: "https://untrusted.example" })).status, 403);
            }
            assert.equal((await request(documentsB + "/" + document.id, {
                method: "DELETE", cookie: loginB.cookie,
            })).status, 404);
            assert.equal((await owner(documentsA + "/bad-id", "DELETE")).status, 400);
            for (const name of ["  ", "../test", "x".repeat(254), ".pdf"]) {
                assert.equal((await owner(documentPath, "PATCH", {name})).status, 400);
            }
            assert.equal((await owner(documentPath, "PATCH", { name: "Notes" })).status, 200);
            assert.equal((await owner(documentPath, "GET")).data.document.originalName, "Notes.pdf");
            assert.deepEqual(await storedFiles(), filesAfterUpload);
            assert.equal((await owner(documentPath + "/retry", "POST")).status, 409);
            const races = await Promise.all([1,2].map(() => owner(documentPath + "/reprocess", "POST")));
            assert.deepEqual(races.map(r => r.status).sort(), [202,409]);
            const jobs = require("../services/documentJobService");
            const job = await jobs.claimNextJob();
            assert.equal(job.documentId, document.id);
            assert.equal((await owner(documentPath, "DELETE")).status, 409);
            assert.equal((await owner(workspacePath, "DELETE")).status, 409);
            await jobs.failJob(job.jobId, job.leaseToken, "EXTRACTION_TIMEOUT", false);
            assert.equal((await owner(documentPath + "/retry", "POST")).status, 202);
            const retried = (await owner(documentPath, "GET")).data.document.job;
            assert.equal(retried.status, "queued");
            assert.equal(retried.attemptCount, 0);
            assert.equal(retried.errorCode, null);
            assert.equal((await owner(documentPath, "DELETE")).status, 200);
            assert.equal((await owner(documentPath, "DELETE")).status, 404);
            assert.deepEqual(await storedFiles(), initialFiles);
            assert.equal((await request(documentsA, {
                method: "POST", cookie: loginA.cookie, multipart: makeUpload(),
            })).status, 202);
            assert.equal((await owner(workspacePath, "DELETE")).status, 200);
            assert.equal((await owner(workspacePath, "GET")).status, 404);
            assert.deepEqual(await storedFiles(), initialFiles);

        } finally {
            try {
                if (server?.listening) {
                    await new Promise((resolve, reject) => {
                        server.close(error => {
                            error ? reject(error) : resolve();
                        });
                    });
                }
            } finally {
                const removed = await pool.query(
                    `
                    DELETE FROM documents d
                    USING workspaces w
                    WHERE d.workspace_id = w.id
                    AND w.owner_id = ANY($1::uuid[])
                    RETURNING d.storage_key
                    `,
                    [userIds],
                );

                try {
                    for (const row of removed.rows) {
                        await removeDocumentFile(row.storage_key);
                    }
                } finally {
                    await pool.query(
                        `
                        DELETE FROM users
                        WHERE id = ANY($1::uuid[])
                        `,
                        [userIds],
                    );
                }
            }
        }
    },
);

after(async () => {
    await pool.end();
});
