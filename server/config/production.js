const path = require("node:path");
const fs = require("node:fs");
const { isIP } = require("node:net");
const { z } = require("zod");

function validateProduction(env) {
    if (env.NODE_ENV !== "production") return;
    const required = ["PGHOST", "PGDATABASE", "PGUSER", "FRONTEND_ORIGIN",
        "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM"];
    for (const key of required) {
        if (!env[key]?.trim()) throw new Error("Missing production setting: " + key);
    }
    if (!z.email().safeParse(env.MAIL_FROM).success) {
        throw new Error("MAIL_FROM must be a valid sender address.");
    }
    if (env.BIND_HOST && !isIP(env.BIND_HOST)) {
        throw new Error("BIND_HOST must be an IP address.");
    }
    if (env.PORT && (!/^\d+$/.test(env.PORT) || +env.PORT < 1 || +env.PORT > 65535)) {
        throw new Error("Invalid PORT.");
    }
    if (env.SERVE_CLIENT && !["true", "false"].includes(env.SERVE_CLIENT)) {
        throw new Error("Invalid SERVE_CLIENT.");
    }
    const dir = env.DOCUMENT_STORAGE_DIR;
    if (!dir || !path.isAbsolute(dir) || !fs.statSync(dir, {throwIfNoEntry:false})?.isDirectory()) {
        throw new Error("Production requires an existing absolute DOCUMENT_STORAGE_DIR.");
    }
    const build = path.resolve(__dirname, "..", "..", "client", "dist");
    const dist = fs.existsSync(build) ? fs.realpathSync(build) : build;
    const relative = path.relative(dist, fs.realpathSync(dir));
    if (relative === "" || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative))) {
        throw new Error("Document storage must be outside the client build.");
    }
}

module.exports = { validateProduction };
