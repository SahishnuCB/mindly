const { frontendOrigin } = require("../config/frontend");

const SAFE_METHODS = new Set([
    "GET",
    "HEAD",
    "OPTIONS",
]);

function requireTrustedOrigin(req, res, next) {
    if (SAFE_METHODS.has(req.method)) {
        return next();
    }

    const origin = req.get("Origin");

    if (origin !== frontendOrigin) {
        return res.status(403).json({
            status: "error",
            message: "Untrusted request origin.",
        });
    }

    return next();
}

module.exports = requireTrustedOrigin;