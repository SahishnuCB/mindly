const pool = require("../config/database");
const {
    registerSchema,
    verifyEmailSchema,
} = require("../validators/authValidator");

const {
    hashPassword,
    verifyPassword,
} = require("../utils/password");

const {
    generateVerificationToken,
    hashVerificationToken,
} = require("../utils/verificationToken");
const {
    sendVerificationEmail,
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

module.exports = {
    register,
    verifyEmail,
};