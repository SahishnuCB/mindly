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
    generateVerificationToken,
    hashVerificationToken,
} = require("../utils/verificationToken");

const {
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendPasswordChangedEmail,
} = require("../services/emailService");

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

        const { token, tokenHash } = generateVerificationToken();

        await pool.query(
            `
            INSERT INTO pending_registrations (
                token_hash,
                name,
                email,
                password_hash
            )
            VALUES ($1, $2, $3, $4)
            `,
            [tokenHash, name, email, passwordHash]
        );

        await sendVerificationEmail(email, token);

        return res.status(202).json({
            status: "success",
            message: "Registration request received. Check your email for next steps.",
        });

    } catch (error) {
        return next(error);
    }
}

async function verifyEmail(req, res, next) {
    res.set("Cache-Control", "no-store");

    const rejectVerification = () =>
        res.status(400).json({
            status: "error",
            message: "Invalid or expired verification details.",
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
            return rejectVerification();
        }

        const activation = await pool.query(
            `
            WITH consumed AS (
                DELETE FROM pending_registrations
                WHERE token_hash = $1
                AND password_hash = $2
                AND expires_at > clock_timestamp()
                RETURNING name, email, password_hash
            )
            INSERT INTO users (
                name,
                email,
                password_hash,
                email_verified_at
            )
            SELECT
                name,
                email,
                password_hash,
                NOW()
            FROM consumed
            ON CONFLICT (email) DO NOTHING
            RETURNING id
            `,
            [tokenHash, passwordHash],
        );

        if (activation.rowCount !== 1) {
            return rejectVerification();
        }

        return res.status(200).json({
            status: "success",
            message: "Email verified successfully. You can now log in.",
        });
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
            `,
            [email],
        );

        const user = result.rows[0];

        const passwordMatches =
            await verifyLoginPassword(
                user?.password_hash ?? null,
                password
            );

        if (
            !user ||
            !passwordMatches ||
            !user.email_verified_at
        ) {
            return rejectLogin();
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

        setSessionCookie(res, session);

        return res.status(200).json({
            status: "success",
            message: "Login successful.",
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                emailVerified: true,
            },
        });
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

function forgotPassword(req, res) {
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

    // Return the same response regardless of account
    // existence, before performing email delivery.

    res.status(202).json({
        status: "success",
        message: "If an eligible account exists, password reset instructions will be sent.",
    });

    setImmediate(async () => {
        try {
            const reset = await createPasswordReset(email);

            if (reset) {
                await sendPasswordResetEmail(
                    reset.email,
                    reset.token,
                );
            }
        } catch {
            console.error(
                "Password recovery delivery failed."
            );
        }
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

        // Password reset has already committed.
        // Notification failure must not undo it.

        setImmediate(async () => {
            try {
                await sendPasswordChangedEmail(
                    result.email,
                );
            } catch {
                console.error(
                    "Password change notification failed."
                );
            }
        });

    } catch (error) {
        return next(error);
    }
}

module.exports = {
    register,
    verifyEmail,
    login,
    getCurrentUser,
    logout,
    forgotPassword,
    resetPassword,
};