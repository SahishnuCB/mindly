const { rateLimit } = require("express-rate-limit");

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

module.exports = {
    registrationLimiter,
};