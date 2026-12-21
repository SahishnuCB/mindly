const express = require("express");
const {
    register,
    verifyEmail,
    login,
    getCurrentUser,
    logout,
} = require("../controllers/authController");

const {
    registrationLimiter,
    verificationLimiter,
    loginLimiter,
    loginAccountLimiter,
} = require("../middleware/authRateLimiter");
const requireAuth = require("../middleware/requireAuth");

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

router.post(
    "/login",
    loginLimiter,
    (req, res, next) => {
        if (!req.is("application/json")) {
            return res.status(415).json({
                status: "error",
                message: "Expected application/json.",
            });
        }

        next();
    },
    loginAccountLimiter,
    login,
);

router.get("/me", requireAuth, getCurrentUser);

router.post("/logout", logout);

module.exports = router;