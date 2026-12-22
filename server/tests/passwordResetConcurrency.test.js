const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

const pool = require("../config/database");

const {
    hashPassword,
    verifyPassword,
} = require("../utils/password");

const {
    createPasswordReset,
    resetPassword,
} = require("../services/passwordResetService");

const {
    createSession,
    getSessionUser,
} = require("../services/sessionService");


const localTestAllowed =
    process.env.MINDLY_RUN_LOCAL_DB_TESTS === "1" &&
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1"].includes(process.env.PGHOST);


test(
    "Password reset revokes sessions and rejects stale credentials",
    { skip: !localTestAllowed },

    async () => {
        const email =
            `concurrency-${randomUUID()}@example.test`;

        const oldPassword = "Mindly-Test-Original-123!";
        const newPassword = "Mindly-Test-Updated-456!";

        const oldHash = await hashPassword(oldPassword);

        const fixture = await pool.query(
            `
            INSERT INTO users (
                name,
                email,
                password_hash,
                email_verified_at
            )
            VALUES ($1, $2, $3, NOW())
            RETURNING id
            `,
            ["Concurrency Test", email, oldHash],
        );

        const userId = fixture.rows[0].id;

        try {
            const existingSession =
                await createSession(userId, oldHash);

            assert.ok(existingSession);

            const recovery =
                await createPasswordReset(email);

            assert.ok(recovery);

            // Simulate session creation racing against
            // a password reset.

            const [racingSession, resetResult] =
                await Promise.all([
                    createSession(userId, oldHash),

                    resetPassword(
                        recovery.token,
                        newPassword,
                    ),
                ]);

            assert.ok(resetResult);

            // Existing session must be invalid.

            assert.equal(
                await getSessionUser(existingSession.token),
                null,
            );

            // If the racing login created a session,
            // the reset must have revoked it.

            if (racingSession) {
                assert.equal(
                    await getSessionUser(racingSession.token),
                    null,
                );
            }

            // A login using previously verified credentials
            // must not create a session after the reset.

            assert.equal(
                await createSession(userId, oldHash),
                null,
            );

            const account = await pool.query(
                `
                SELECT password_hash
                FROM users
                WHERE id = $1
                `,
                [userId],
            );

            const currentHash =
                account.rows[0].password_hash;

            assert.equal(
                await verifyPassword(
                    currentHash,
                    newPassword,
                ),
                true,
            );

            const freshSession =
                await createSession(userId, currentHash);

            assert.ok(freshSession);

            assert.equal(
                await resetPassword(
                    recovery.token,
                    oldPassword,
                ),
                null,
            );

        } finally {
            // Remove only the account created by this test.
            // Foreign keys also remove its sessions and tokens.

            await pool.query(
                "DELETE FROM users WHERE id = $1",
                [userId],
            );
        }
    },
);


after(async () => {
    await pool.end();
});