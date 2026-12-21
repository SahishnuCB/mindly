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

module.exports = {
    registerSchema,
};