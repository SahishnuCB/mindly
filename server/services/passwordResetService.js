const pool = require("../config/database");

const {

    hashVerificationToken,
} = require("../utils/verificationToken");

const {
    hashPassword,
} = require("../utils/password");


const { issueLink } = require("../utils/mailToken");

async function createPasswordReset(email) {
    const { token, tokenHash, id } = issueLink("reset");

    const result = await pool.query(
        `
        WITH eligible_user AS (
            SELECT id
            FROM users
            WHERE email = $1
              AND email_verified_at IS NOT NULL
              AND password_hash IS NOT NULL
            FOR UPDATE
        ), issued AS (
        INSERT INTO password_reset_tokens (
            user_id,
            token_hash,
            created_at,
            expires_at
        )
        SELECT
            id,
            $2,
            NOW(),
            NOW() + INTERVAL '30 minutes'
        FROM eligible_user
        ON CONFLICT (user_id)
        DO UPDATE SET
            token_hash = EXCLUDED.token_hash,
            created_at = EXCLUDED.created_at,
            expires_at = EXCLUDED.expires_at
        RETURNING user_id,token_hash,expires_at)
        INSERT INTO email_outbox (id,kind,user_id,reset_hash,expires_at)
        SELECT $3,'reset',user_id,token_hash,expires_at FROM issued
        `,
        [email, tokenHash, id],
    );

    if (result.rowCount !== 1) {
        return null;
    }

    return {
        email,
        token,
    };
}


async function resetPassword(token, password) {
    const tokenHash = hashVerificationToken(token);

    // Check that the token exists before performing
    // expensive password hashing.

    const lookup = await pool.query(
        `
        SELECT user_id
        FROM password_reset_tokens
        WHERE token_hash = $1
          AND expires_at > clock_timestamp()
        `,
        [tokenHash],
    );

    if (lookup.rowCount !== 1) {
        return null;
    }

    const userId = lookup.rows[0].user_id;

    const passwordHash = await hashPassword(password);

    const client = await pool.connect();

    let discardClient = false;

    try {
        await client.query("BEGIN");

        // Serialize password changes for this account.

        const account = await client.query(
            `
            SELECT id, email
            FROM users
            WHERE id = $1
                AND email_verified_at IS NOT NULL
                AND password_hash IS NOT NULL
            FOR UPDATE
            `,
            [userId],
        );

        if (account.rowCount !== 1) {
            await client.query("ROLLBACK");

            return null;
        }

        // Recheck and consume the token inside
        // the transaction.

        const consumed = await client.query(
            `
            DELETE FROM password_reset_tokens
            WHERE user_id = $1
                AND token_hash = $2
                AND expires_at > clock_timestamp()
            RETURNING user_id
            `,
            [userId, tokenHash],
        );

        if (consumed.rowCount !== 1) {
            await client.query("ROLLBACK");

            return null;
        }

        // Update the account password.

        await client.query(
            `
            UPDATE users
            SET password_hash = $2,
                updated_at = clock_timestamp()
            WHERE id = $1
            `,
            [userId, passwordHash],
        );

        // Revoke every existing session.

        await client.query(
            `
            DELETE FROM user_sessions
            WHERE user_id = $1
            `,
            [userId],
        );

        await client.query(`
            INSERT INTO email_outbox (kind,user_id,expires_at)
            VALUES ('changed',$1,now()+interval '24 hours')`, [userId]);
        await client.query("COMMIT");

        return {
            email: account.rows[0].email,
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


module.exports = {
    createPasswordReset,
    resetPassword,
};
