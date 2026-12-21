const express = require("express");
const {
    register,
    verifyEmail,
} = require("../controllers/authController");

const {
    registrationLimiter,
    verificationLimiter,
} = require("../middleware/authRateLimiter");

const router = express.Router();

router.post(
    "/register",
    registrationLimiter,
    (req, res, next) => {
        if (!req.is("application/json")) {
            return res.status(415).json({
                status: "error",
                message: "Expected application/json.",
            });
        }

        next();
    },
    register
);

router.post(
    "/verify-email",
    verificationLimiter,
    (req, res, next) => {
        if (!req.is("application/json")) {
            return res.status(415).json({
                status: "error",
                message: "Content-Type must be application/json.",
            });
        }

        next();
    },
    verifyEmail,
);

module.exports = router;