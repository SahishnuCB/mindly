const { PostgresRateLimitStore } = require("../services/rateLimitStore");
const { rateLimit } = require("express-rate-limit");
const { createHash } = require("node:crypto");

const {
    loginSchema,
    forgotPasswordSchema,
} = require("../validators/authValidator");

const registrationLimiter = rateLimit({
    store: new PostgresRateLimitStore("registrationLimiter"),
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
    store: new PostgresRateLimitStore("verificationLimiter"),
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
    store: new PostgresRateLimitStore("loginLimiter"),
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        status: "error",
        message: "Too many login attempts. Please try again later.",
    },
});

const loginStore = new PostgresRateLimitStore("loginAccountLimiter");
const countLogin = rateLimit({
    store: loginStore,
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    requestPropertyName: "accountLimit",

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

// Refund successful logins only in the window that charged this request.
// The generic store decrement hook does not receive the original reset time.
function loginAccountLimiter(req, res, next) {
    return countLogin(req, res, error => {
        if (error) return next(error);
        const charge = req.accountLimit;
        if (charge) res.once("finish", () => {
            if (res.statusCode < 400) {
                loginStore.decrement(charge.key, charge.resetTime)
                    .catch(() => console.error("Login rate limit refund failed."));
            }
        });
        next();
    });
}

const forgotPasswordLimiter = rateLimit({
    store: new PostgresRateLimitStore("forgotPasswordLimiter"),
    windowMs: 15 * 60 * 1000,
    limit: 15,

    standardHeaders: "draft-8",
    legacyHeaders: false,

    message: {
        status: "error",
        message: "Too many recovery attempts. Please try again later.",
    },
});


const resendLimiter = rateLimit({
    store: new PostgresRateLimitStore("resendLimiter"),
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { status: "error", message: "Too many resend requests. Try again in 15 minutes." },
});

function emailLimiter(scope, message) {
    return rateLimit({
        store: new PostgresRateLimitStore(scope),
        windowMs: 30 * 60 * 1000,
        limit: 3,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        skip: req => !forgotPasswordSchema.safeParse(req.body).success,
        keyGenerator: req => {
            const { email } = forgotPasswordSchema.parse(req.body);
            return createHash("sha256").update(email).digest("hex");
        },
        message: { status: "error", message },
    });
}

const forgotPasswordAccountLimiter = emailLimiter("forgotPasswordAccountLimiter",
    "Too many recovery attempts. Please try again later.");
const resendAccountLimiter = emailLimiter("resendAccountLimiter",
    "Too many resend requests. Try again in 30 minutes.");


const resetPasswordLimiter = rateLimit({
    store: new PostgresRateLimitStore("resetPasswordLimiter"),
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
    resendLimiter,
    resendAccountLimiter,
    registrationLimiter,
    verificationLimiter,
    loginLimiter,
    loginAccountLimiter,
    forgotPasswordLimiter,
    forgotPasswordAccountLimiter,
    resetPasswordLimiter,
};
