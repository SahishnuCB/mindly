const pool = require("../config/database");

const {
    generateSessionToken,
    hashSessionToken,
    isValidSessionToken,
} = require("../utils/sessionToken");

async function createSession(userId, expectedPasswordHash, db = pool) {
    if (
        typeof expectedPasswordHash !== "string" ||
        expectedPasswordHash.length === 0
    ) {
        return null;
    }

    const { token, tokenHash } = generateSessionToken();

    const result = await db.query(
        `
        WITH eligible_user AS (
            SELECT id
            FROM users
            WHERE id = $2
                AND email_verified_at IS NOT NULL
                AND password_hash = $3
            FOR UPDATE
        )
        INSERT INTO user_sessions (
            token_hash,
            user_id
        )
        SELECT $1, id
        FROM eligible_user
        RETURNING expires_at
        `,
        [tokenHash, userId, expectedPasswordHash],
    );

    if (result.rowCount !== 1) {
        return null;
    }

    return {
        token,
        expiresAt: result.rows[0].expires_at,
    };
}

async function getSessionUser(token) {
    if (!isValidSessionToken(token)) {
        return null;
    }

    const result = await pool.query(
        `
        SELECT
            u.id,
            u.name,
            u.email,
            u.email_verified_at,
            s.expires_at
        FROM user_sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1
            AND s.expires_at > NOW()
            AND u.email_verified_at IS NOT NULL
        `,
        [hashSessionToken(token)],
    );

    return result.rows[0] ?? null;
}

async function revokeSession(token, db = pool) {
    if (!isValidSessionToken(token)) {
        return false;
    }

    const result = await db.query(
        `
        DELETE FROM user_sessions
        WHERE token_hash = $1
        `,
        [hashSessionToken(token)],
    );

    return result.rowCount === 1;
}

module.exports = {
    createSession,
    getSessionUser,
    revokeSession,
};
