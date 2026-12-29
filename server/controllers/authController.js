const pool = require("../config/database");

const {
    createPasswordReset,
    resetPassword: resetAccountPassword,
} = require("../services/passwordResetService");

const {
    createSession,
    revokeSession,
} = require("../services/sessionService");

const {
    SESSION_COOKIE_NAME,
    setSessionCookie,
    clearSessionCookie,
} = require("../config/sessionCookie");

const {
    registerSchema,
    verifyEmailSchema,
    loginSchema,
    forgotPasswordSchema,
    resetPasswordSchema,
} = require("../validators/authValidator");

const {
    hashPassword,
    verifyPassword,
    verifyLoginPassword,
} = require("../utils/password");

const {
    hashVerificationToken,
} = require("../utils/verificationToken");

const { issueLink } = require("../utils/mailToken");

async function register(req, res, next) {
    res.set("Cache-Control", "no-store");

    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid registration details.",
        });
    }

    const { name, email, password } = validation.data;

    try {
        const passwordHash = await hashPassword(password);

        const { id, tokenHash } = issueLink("verify");

        await pool.query(
            `
            WITH pending AS (INSERT INTO pending_registrations (
                token_hash,
                name,
                email,
                password_hash
            )
            VALUES ($1, $2, $3, $4) RETURNING token_hash, expires_at)
            INSERT INTO email_outbox (id,kind,registration_hash,expires_at)
            SELECT $5,'verify',token_hash,expires_at FROM pending
            `,
            [tokenHash, name, email, passwordHash, id]
        );

        return res.status(202).json({
            status: "success",
            message: "Registration request received. Check your email for next steps.",
        });

    } catch (error) {
        return next(error);
    }
}

async function resendVerification(req, res) {
    res.set("Cache-Control", "no-store");
    const validation = forgotPasswordSchema.safeParse(req.body);
    if (!validation.success) {
        return res.status(400).json({ status: "error", message: "Enter a valid email address." });
    }

    // Keep earlier links valid. An anonymous resend must not cancel a valid request.
    const { id, tokenHash } = issueLink("verify");
    await pool.query(`
        WITH pending AS (
            INSERT INTO pending_registrations (token_hash, name, email, password_hash)
            SELECT $2, name, email, password_hash FROM pending_registrations
            WHERE email = $1 AND expires_at > now()
              AND NOT EXISTS (SELECT 1 FROM users WHERE email = $1)
            ORDER BY created_at DESC, token_hash LIMIT 1
            RETURNING token_hash, expires_at
        )
        INSERT INTO email_outbox (id, kind, registration_hash, expires_at)
        SELECT $3, 'verify', token_hash, expires_at FROM pending
    `, [validation.data.email, tokenHash, id]);
    res.status(202).json({
        status: "success",
        message: "If your registration is still active, a new link is on its way. If it expired, sign up again.",
    });
}

function signedIn(res, user, session) {
    setSessionCookie(res, session);
    return res.status(200).json({
        status: "success",
        message: "Login successful.",
        user: { id: user.id, name: user.name, email: user.email, emailVerified: true },
    });
}

async function verifyEmail(req, res, next) {
    res.set("Cache-Control", "no-store");

    const rejectVerification = () =>
        res.status(400).json({
            status: "error",
            code: "LINK_UNAVAILABLE",
            message: "This link has expired, was already used or is incomplete. Log in if you verified your email, or sign up again.",
        });

    const validation = verifyEmailSchema.safeParse(req.body);

    if (!validation.success) {
        return rejectVerification();
    }

    const { token, password } = validation.data;

    try {
        const tokenHash = hashVerificationToken(token);

        const result = await pool.query(
            `
            SELECT password_hash
            FROM pending_registrations
            WHERE token_hash = $1
            AND expires_at > NOW()
            `,
            [tokenHash],
        );

        if (result.rowCount !== 1) {
            return rejectVerification();
        }

        const passwordHash = result.rows[0].password_hash;

        const passwordMatches = await verifyPassword(
            passwordHash,
            password,
        );

        if (!passwordMatches) {
            return res.status(400).json({
                status: "error",
                message: "That password doesn't match your registration. Try again.",
            });
        }

        // Only the winning insert can establish a session. Roll back activation
        // and token consumption together if session creation fails.
        const db = await pool.connect();
        try {
            await db.query("BEGIN");
            const { rows: [user] } = await db.query(`
                INSERT INTO users (name, email, password_hash, email_verified_at)
                SELECT name, email, password_hash, now() FROM pending_registrations
                WHERE token_hash = $1 AND password_hash = $2 AND expires_at > clock_timestamp()
                ON CONFLICT (email) DO NOTHING
                RETURNING id, name, email
            `, [tokenHash, passwordHash]);
            if (!user) {
                await db.query("ROLLBACK");
                return rejectVerification();
            }
            await db.query("DELETE FROM pending_registrations WHERE email = $1", [user.email]);
            await revokeSession(req.cookies?.[SESSION_COOKIE_NAME], db);
            const session = await createSession(user.id, passwordHash, db);
            if (!session) throw new Error("Could not establish verified session.");
            await db.query("COMMIT");
            return signedIn(res, user, session);
        } catch (error) {
            await db.query("ROLLBACK");
            throw error;
        } finally {
            db.release();
        }
    } catch (error) {
        return next(error);
    }
}

async function login(req, res, next) {
    res.set("Cache-Control", "no-store");

    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid login details.",
        });
    }

    const { email, password } = validation.data;

    const rejectLogin = () =>
        res.status(401).json({
            status: "error",
            message: "Invalid email or password, or account unavailable.",
        });

    try {
        const result = await pool.query(
            `
            SELECT
                id,
                name,
                email,
                password_hash,
                email_verified_at
            FROM users
            WHERE email = $1
            UNION ALL
            (SELECT NULL, name, email, password_hash, NULL
             FROM pending_registrations
             WHERE email = $1 AND expires_at > now()
               AND NOT EXISTS (SELECT 1 FROM users WHERE email = $1)
             ORDER BY created_at DESC, token_hash LIMIT 1)
            `,
            [email],
        );

        const user = result.rows[0];

        const passwordMatches =
            await verifyLoginPassword(
                user?.password_hash ?? null,
                password
            );

        if (!user || !passwordMatches) {
            return rejectLogin();
        }
        if (!user.email_verified_at) {
            return res.status(403).json({
                status: "error",
                code: "EMAIL_UNVERIFIED",
                message: "Verify your email before you log in.",
            });
        }

        const previousToken =
            req.cookies?.[SESSION_COOKIE_NAME];

        await revokeSession(previousToken);

        const session = await createSession(
            user.id,
            user.password_hash,
        );

        if (!session) {
            return rejectLogin();
        }

        return signedIn(res, user, session);
    } catch (error) {
        return next(error);
    }
}

function getCurrentUser(req, res) {
    res.set("Cache-Control", "no-store");

    return res.status(200).json({
        status: "success",
        user: req.user,
    });
}

async function logout(req, res, next) {
    res.set("Cache-Control", "no-store");

    try {
        const token =
            req.cookies?.[SESSION_COOKIE_NAME];

        await revokeSession(token);

        clearSessionCookie(res);

        return res.status(200).json({
            status: "success",
            message: "Logged out successfully.",
        });
    } catch (error) {
        return next(error);
    }
}

async function forgotPassword(req, res) {
    res.set("Cache-Control", "no-store");

    const validation =
        forgotPasswordSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid recovery details.",
        });
    }

    const { email } = validation.data;

    // Acknowledge only after the eligible account's outbox write commits.
    await createPasswordReset(email);
    res.status(202).json({
        status: "success",
        message: "If an eligible account exists, password reset instructions will be sent.",
    });

}


async function resetPassword(req, res, next) {
    res.set("Cache-Control", "no-store");

    const validation =
        resetPasswordSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid password reset details.",
        });
    }

    const { token, password } = validation.data;

    try {
        const result = await resetAccountPassword(
            token,
            password,
        );

        if (!result) {
            return res.status(400).json({
                status: "error",
                message: "Invalid or expired password reset link.",
            });
        }

        clearSessionCookie(res);

        res.status(200).json({
            status: "success",
            message: "Password reset successfully. Please log in again.",
        });


    } catch (error) {
        return next(error);
    }
}

module.exports = {
    resendVerification,
    register,
    verifyEmail,
    login,
    getCurrentUser,
    logout,
    forgotPassword,
    resetPassword,
};
