const fs = require("node:fs/promises");
const { documentStorageDirectory, getDocumentPath } = require("../config/documentStorage");
const { inspectPdf, PdfValidationError } = require("../utils/inspectPdf");

async function queueReport(db) {
    const { rows } = await db.query(`
        SELECT count(*) FILTER (WHERE status='queued')::int AS queued,
            count(*) FILTER (WHERE status='processing')::int AS processing,
            count(*) FILTER (WHERE status='failed' AND finished_at > now()-interval '24 hours')::int AS "failedLastDay",
            count(*) FILTER (WHERE lease_expires_at <= now())::int AS "expiredLeases",
            greatest(0, extract(epoch FROM now()-min(available_at)
                FILTER (WHERE status='queued')))::int AS "oldestReadySeconds"
        FROM document_jobs`);
    const disk = await fs.statfs(documentStorageDirectory);
    const mail = await db.query(`
        SELECT count(*) FILTER (WHERE NOT failed AND attempts < 6)::int AS "mailPending",
            count(*) FILTER (WHERE failed OR (attempts >= 6 AND available_at <= now()))::int AS "mailFailed"
        FROM email_outbox WHERE expires_at > now()`);
    return { ...rows[0], ...mail.rows[0], freeBytes: disk.bavail * disk.bsize };
}

async function auditDocuments(db) {
    const report = { checked: 0, missing: 0, invalid: 0, unregistered: 0 };
    let cursor = null;
    for (;;) {
        const { rows } = await db.query(`
            SELECT storage_key, size_bytes, content_sha256 FROM documents
            WHERE ($1::uuid IS NULL OR storage_key > $1)
            ORDER BY storage_key LIMIT 250`, [cursor]);
        for (const row of rows) {
            cursor = row.storage_key;
            report.checked++;
            try {
                const stat = await fs.lstat(getDocumentPath(cursor));
                if (!stat.isFile() || stat.size !== row.size_bytes) {
                    report.invalid++;
                    continue;
                }
                const { contentHash } = await inspectPdf(cursor);
                if (!contentHash.equals(row.content_sha256)) report.invalid++;
            } catch (error) {
                if (error.code === "ENOENT") report.missing++;
                else if (error instanceof PdfValidationError) report.invalid++;
                else throw error;
            }
        }
        if (rows.length < 250) break;
    }
    const directory = await fs.opendir(documentStorageDirectory);
    let batch = [];
    async function countUnregistered() {
        const result = await db.query(
            "SELECT storage_key FROM documents WHERE storage_key = ANY($1::uuid[])",
            [batch],
        );
        report.unregistered += batch.length - result.rowCount;
        batch = [];
    }
    for await (const entry of directory) {
        if (!entry.name.endsWith(".pdf")) continue;
        const key = entry.name.slice(0, -4);
        try { getDocumentPath(key); }
        catch { report.unregistered++; continue; }
        batch.push(key);
        if (batch.length === 250) await countUnregistered();
    }
    if (batch.length) await countUnregistered();
    return report;
}

async function expireAuth(db, apply) {
    const counts = {};
    for (const table of ["user_sessions", "password_reset_tokens", "pending_registrations"]) {
        const result = await db.query(apply
            ? `DELETE FROM ${table} WHERE expires_at <= now()`
            : `SELECT count(*)::int AS n FROM ${table} WHERE expires_at <= now()`);
        counts[table] = apply ? result.rowCount : result.rows[0].n;
    }
    return counts;
}

module.exports = { auditDocuments, queueReport, expireAuth };
