const express = require("express");
const { register } = require("../controllers/authController");
const {
    registrationLimiter,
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

module.exports = router;