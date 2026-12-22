const { rateLimit } = require("express-rate-limit");
const { createHash } = require("node:crypto");

const {
    loginSchema,
    forgotPasswordSchema,
} = require("../validators/authValidator");

const registrationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,

    limit: 5,

    standardHeaders: "draft-8",

    legacyHeaders: false,

    message: {
        status: "error",
        message: "Too many registration attempts. Please try again later.",
    },
});

const verificationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        status: "error",
        message: "Too many verification attempts. Please try again later.",
    },
});

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        status: "error",
        message: "Too many login attempts. Please try again later.",
    },
});

const loginAccountLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,

    skip: (req) => !loginSchema.safeParse(req.body).success,

    keyGenerator: (req) => {
        const { email } = loginSchema.parse(req.body);

        return createHash("sha256")
            .update(email)
            .digest("hex");
    },

    message: {
        status: "error",
        message: "Too many login attempts. Please try again later.",
    },
});

const forgotPasswordLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,

    standardHeaders: "draft-8",
    legacyHeaders: false,

    message: {
        status: "error",
        message: "Too many recovery attempts. Please try again later.",
    },
});


const forgotPasswordAccountLimiter = rateLimit({
    windowMs: 30 * 60 * 1000,
    limit: 3,

    standardHeaders: "draft-8",
    legacyHeaders: false,

    skip: (req) =>
        !forgotPasswordSchema.safeParse(req.body).success,

    keyGenerator: (req) => {
        const { email } =
            forgotPasswordSchema.parse(req.body);

        return createHash("sha256")
            .update(email)
            .digest("hex");
    },

    message: {
        status: "error",
        message: "Too many recovery attempts. Please try again later.",
    },
});


const resetPasswordLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,

    standardHeaders: "draft-8",
    legacyHeaders: false,

    message: {
        status: "error",
        message: "Too many reset attempts. Please try again later.",
    },
});

module.exports = {
    registrationLimiter,
    verificationLimiter,
    loginLimiter,
    loginAccountLimiter,
    forgotPasswordLimiter,
    forgotPasswordAccountLimiter,
    resetPasswordLimiter,
};