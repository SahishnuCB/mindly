const pool = require("../config/database");
const { registerSchema } = require("../validators/authValidator");
const { hashPassword } = require("../utils/password");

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

        await pool.query(
            `
            INSERT INTO users (
                name,
                email,
                password_hash
            )
            VALUES ($1, $2, $3)
            ON CONFLICT (email) DO NOTHING
            `,
            [name, email, passwordHash]
        );

        return res.status(202).json({
            status: "success",
            message: "Registration request received.",
        });

    } catch (error) {
        return next(error);
    }
}

module.exports = {
    register,
};