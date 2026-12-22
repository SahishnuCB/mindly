const { z } = require("zod");

const registerSchema = z.object({
    name: z.string()
        .trim()
        .min(1)
        .max(120),

    email: z.string()
        .trim()
        .toLowerCase()
        .max(254)
        .email(),

    password: z.string()
        .refine(
            (password) => {
                const length = Array.from(password).length;
                return length >= 15 && length <= 128;
            },
            {
                message: "Password must contain 15 to 128 characters.",
            }
        ),
}).strict();

const verifyEmailSchema = z.object({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    password: registerSchema.shape.password,
}).strict();

const loginSchema = registerSchema.pick({
    email: true,
    password: true,
}).strict();

const forgotPasswordSchema = registerSchema.pick({
    email: true,
}).strict();

const resetPasswordSchema = z.object({
    token: verifyEmailSchema.shape.token,
    password: registerSchema.shape.password,
}).strict();

module.exports = {
    registerSchema,
    verifyEmailSchema,
    loginSchema,
    forgotPasswordSchema,
    resetPasswordSchema,
};