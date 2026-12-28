const fs = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const { documentStorageDirectory } = require("../config/documentStorage");
const pool = require("../config/database");

async function probeStorage(directory) {
    const probe = path.join(directory, ".ready-" + randomUUID());
    const handle = await fs.open(probe, "wx", 0o600);
    try {
        await handle.writeFile("ok");
    } finally {
        await handle.close().finally(() => fs.unlink(probe));
    }
}

async function checkDependencies() {
    await Promise.all([
        pool.query({
            text: `SELECT 1 FROM rate_limit_windows, email_outbox, users, pending_registrations, user_sessions,
                password_reset_tokens, workspaces, documents, document_jobs,
                document_extractions, workspace_concepts, workspace_relationships,
                document_concept_sources, document_relationship_sources LIMIT 0`,
            query_timeout: 3000,
        }),
        probeStorage(documentStorageDirectory),
    ]);
}

// Coalesce concurrent health checks and briefly cache both outcomes.
function readiness(check = checkDependencies, ttl = 3000) {
    let pending;
    let expires = 0;
    return async (_req, res) => {
        if (!pending || Date.now() >= expires) {
            expires = Infinity;
            pending = Promise.resolve().then(check)
                .then(() => true, () => false)
                .finally(() => { expires = Date.now() + ttl; });
        }
        const ready = await pending;
        res.set("Cache-Control", "no-store").status(ready ? 200 : 503)
            .json({ status: ready ? "ready" : "unavailable" });
    };
}

module.exports = { readiness, probeStorage, checkDependencies };
