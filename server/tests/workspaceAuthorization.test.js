const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");

const pool = require("../config/database");

const {
    hashPassword,
    initializePasswordVerification,
} = require("../utils/password");


const localTestAllowed =
    process.env.MINDLY_RUN_LOCAL_DB_TESTS === "1" &&
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1"].includes(process.env.PGHOST);


test(
    "Workspace API enforces ownership and authentication",
    { skip: !localTestAllowed },

    async () => {
        const app = require("../app");

        const {
            frontendOrigin,
        } = require("../config/frontend");

        await initializePasswordVerification();

        const password = "Mindly-Workspace-Test-123!";
        const passwordHash = await hashPassword(password);

        const emailA =
            `workspace-a-${randomUUID()}@example.test`;

        const emailB =
            `workspace-b-${randomUUID()}@example.test`;

        const fixture = await pool.query(
            `
            INSERT INTO users (
                name,
                email,
                password_hash,
                email_verified_at
            )
            VALUES
                ('User A', $1, $3, NOW()),
                ('User B', $2, $3, NOW())
            RETURNING id, email
            `,
            [emailA, emailB, passwordHash],
        );

        const users = fixture.rows;

        let server;

        try {
            server = app.listen(0, "127.0.0.1");

            await once(server, "listening");

            const base =
                `http://127.0.0.1:${server.address().port}`;

            async function request(
                path,
                {
                    method = "GET",
                    cookie,
                    body,
                    origin = frontendOrigin,
                } = {},
            ) {
                const headers = {
                    Origin: origin,
                };

                if (cookie) {
                    headers.Cookie = cookie;
                }

                if (body !== undefined) {
                    headers["Content-Type"] =
                        "application/json";
                }

                const response = await fetch(
                    `${base}${path}`,
                    {
                        method,
                        headers,
                        body: body === undefined
                            ? undefined
                            : JSON.stringify(body),
                    },
                );

                return {
                    status: response.status,
                    data: await response.json(),
                    cookie: response.headers
                        .get("set-cookie")
                        ?.split(";")[0],
                };
            }


            // Authenticate two independent users.

            const loginA = await request(
                "/api/auth/login",
                {
                    method: "POST",
                    body: {
                        email: emailA,
                        password,
                    },
                },
            );

            const loginB = await request(
                "/api/auth/login",
                {
                    method: "POST",
                    body: {
                        email: emailB,
                        password,
                    },
                },
            );

            assert.equal(loginA.status, 200);
            assert.equal(loginB.status, 200);

            assert.ok(loginA.cookie);
            assert.ok(loginB.cookie);


            // Unauthenticated access is denied.

            const unauthenticated = await request(
                "/api/workspaces"
            );

            assert.equal(
                unauthenticated.status,
                401,
            );


            // User A creates a workspace.

            const created = await request(
                "/api/workspaces",
                {
                    method: "POST",
                    cookie: loginA.cookie,
                    body: {
                        name: "Private Workspace",
                        description: "Owned by User A.",
                    },
                },
            );

            assert.equal(created.status, 201);

            const workspaceId =
                created.data.workspace.id;

            const workspacePath =
                `/api/workspaces/${workspaceId}`;


            // The owner can access it.

            const ownerRead = await request(
                workspacePath,
                {
                    cookie: loginA.cookie,
                },
            );

            assert.equal(ownerRead.status, 200);


            // User B cannot access User A's workspace.

            const foreignRead = await request(
                workspacePath,
                {
                    cookie: loginB.cookie,
                },
            );

            assert.equal(foreignRead.status, 404);


            // User B cannot modify User A's workspace.

            const foreignUpdate = await request(
                workspacePath,
                {
                    method: "PATCH",
                    cookie: loginB.cookie,
                    body: {
                        name: "Unauthorized Modification",
                    },
                },
            );

            assert.equal(foreignUpdate.status, 404);


            // User B's workspace list must not expose
            // User A's workspace.

            const foreignList = await request(
                "/api/workspaces",
                {
                    cookie: loginB.cookie,
                },
            );

            assert.equal(foreignList.status, 200);

            assert.equal(
                foreignList.data.workspaces.length,
                0,
            );


            // Attempt to assign ownership manually.

            const ownerInjection = await request(
                "/api/workspaces",
                {
                    method: "POST",
                    cookie: loginB.cookie,
                    body: {
                        name: "Invalid Workspace",
                        owner_id: users.find(
                            (user) => user.email === emailA
                        ).id,
                    },
                },
            );

            assert.equal(ownerInjection.status, 400);


            // Reject writes from untrusted origins.

            const crossOriginUpdate = await request(
                workspacePath,
                {
                    method: "PATCH",
                    cookie: loginA.cookie,
                    origin: "https://untrusted.example",
                    body: {
                        name: "Invalid Modification",
                    },
                },
            );

            assert.equal(crossOriginUpdate.status, 403);


            // Confirm that unauthorized requests
            // did not modify the workspace.

            const finalRead = await request(
                workspacePath,
                {
                    cookie: loginA.cookie,
                },
            );

            assert.equal(finalRead.status, 200);

            assert.equal(
                finalRead.data.workspace.name,
                "Private Workspace",
            );

        } finally {
            try {
                if (server?.listening) {
                    await new Promise(
                        (resolve, reject) => {
                            server.close((error) => {
                                if (error) {
                                    reject(error);
                                } else {
                                    resolve();
                                }
                            });
                        }
                    );
                }

            } finally {
                await pool.query(
                    `
                    DELETE FROM users
                    WHERE id = ANY($1::uuid[])
                    `,
                    [users.map((user) => user.id)],
                );
            }
        }
    },
);


after(async () => {
    await pool.end();
});