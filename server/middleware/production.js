const { isIP } = require("node:net");

function configureProxy(app, address) {
    if (!address) return;
    if (!isIP(address) || ["0.0.0.0", "::"].includes(address)) {
        throw new Error("TRUSTED_PROXY_IP must be one explicit proxy address.");
    }
    app.set("trust proxy", address);
}

function productionHeaders(req, res, next) {
    res.set({
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Content-Security-Policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    });
    if (req.secure) res.set("Strict-Transport-Security", "max-age=31536000");
    if (req.path.startsWith("/api/")) res.set("Cache-Control", "no-store");
    next();
}

module.exports = { configureProxy, productionHeaders };
