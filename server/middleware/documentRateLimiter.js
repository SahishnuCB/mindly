const { PostgresRateLimitStore } = require("../services/rateLimitStore");
const { rateLimit } = require("express-rate-limit");


const documentUploadLimiter = rateLimit({
    store: new PostgresRateLimitStore("documentUploadLimiter"),
    windowMs: 15 * 60 * 1000,

    limit: 20,

    standardHeaders: "draft-8",

    legacyHeaders: false,

    keyGenerator: (req) => req.user.id,

    message: {
        status: "error",
        message: "Too many document uploads. Please try again later.",
    },
});


module.exports = {
    documentUploadLimiter,
};
