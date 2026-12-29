const express = require("express");

const {
    register,
    resendVerification,
    verifyEmail,
    login,
    getCurrentUser,
    logout,
    forgotPassword,
    resetPassword,
} = require("../controllers/authController");

const {
    registrationLimiter,
    resendLimiter,
    resendAccountLimiter,
    verificationLimiter,
    loginLimiter,
    loginAccountLimiter,
    forgotPasswordLimiter,
    forgotPasswordAccountLimiter,
    resetPasswordLimiter,
} = require("../middleware/authRateLimiter");

const requireAuth = require("../middleware/requireAuth");

const router = express.Router();

router.post("/resend-verification", resendLimiter, requireJson, resendAccountLimiter, resendVerification);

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

function requireJson(req, res, next) {
    if (!req.is("application/json")) {
        return res.status(415).json({
            status: "error",
            message: "Expected application/json.",
        });
    }

    next();
}


router.post(
    "/forgot-password",
    forgotPasswordLimiter,
    requireJson,
    forgotPasswordAccountLimiter,
    forgotPassword,
);


router.post(
    "/reset-password",
    resetPasswordLimiter,
    requireJson,
    resetPassword,
);

module.exports = router;
