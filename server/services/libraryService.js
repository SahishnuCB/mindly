const pool = require("../config/database");
const { removeDocumentFile } = require("../config/documentStorage");
const { pruneGraph } = require("./workspaceGraphService");

// Serialize against upload registration and graph replacement. Never wait on a
// worker holding a job while it is waiting to acquire this same workspace.
async function mutate(owner, workspace, operation) {
    const db = await pool.connect();
    let discard = false;
    try {
        await db.query("BEGIN");
        const locked = await db.query(`
            SELECT id FROM workspaces WHERE id=$1 AND owner_id=$2 FOR UPDATE
        `, [workspace, owner]);
        const result = locked.rowCount ? await operation(db) : null;
        if (result?.changed && !result.workspaceDeleted) {
            await db.query("UPDATE workspaces SET updated_at=clock_timestamp() WHERE id=$1", [workspace]);
        }
        await db.query("COMMIT");
        return result;
    } catch (error) {
        try {
            await db.query("ROLLBACK");
        } catch {
            discard = true;
        }
        if (error.code === "55P03") return { conflict: true };
        throw error;
    } finally {
        db.release(discard);
    }
}

function renameDocument(owner, workspace, document, name) {
    return mutate(owner, workspace, async db => {
        const result = await db.query(`
            UPDATE documents SET original_name=$3 WHERE workspace_id=$1 AND id=$2
        `, [workspace, document, name]);
        return result.rowCount ? { changed: true } : null;
    });
}

function queueDocument(owner, workspace, document, expected) {
    return mutate(owner, workspace, async db => {
        const job = await db.query(`
            SELECT j.status FROM document_jobs j JOIN documents d ON d.id=j.document_id
            WHERE d.workspace_id=$1 AND d.id=$2 FOR UPDATE OF j NOWAIT
        `, [workspace, document]);
        if (!job.rowCount) return null;
        if (job.rows[0].status !== expected) return { conflict: true };
        // Keep the last successful projection until completeJob atomically replaces it.
        await db.query(`
            UPDATE document_jobs SET status='queued', attempt_count=0, error_code=NULL,
                started_at=NULL, finished_at=NULL, available_at=clock_timestamp(),
                updated_at=clock_timestamp()
            WHERE document_id=$1
        `, [document]);
        return { changed: true };
    });
}

async function remove(owner, workspace, document = null) {
    const result = await mutate(owner, workspace, async db => {
        const args = [workspace, document];
        const jobs = await db.query(`
            SELECT j.status FROM document_jobs j JOIN documents d ON d.id=j.document_id
            WHERE d.workspace_id=$1 AND ($2::uuid IS NULL OR d.id=$2)
            FOR UPDATE OF j NOWAIT
        `, args);
        if (jobs.rows.some(job => job.status === "processing")) return { conflict: true };
        const removed = await db.query(`
            DELETE FROM documents WHERE workspace_id=$1 AND ($2::uuid IS NULL OR id=$2)
            RETURNING storage_key
        `, args);
        if (document) {
            if (!removed.rowCount) return null;
            await pruneGraph(db, workspace);
        } else {
            await db.query("DELETE FROM workspaces WHERE id=$1 AND owner_id=$2", [workspace, owner]);
        }
        return { changed: true, workspaceDeleted: !document, files: removed.rows };
    });
    if (!result?.changed) return result;
    // Only committed removals may unlink private originals. Audit can detect
    // unregistered files if the filesystem fails or the process is interrupted.
    const cleanup = await Promise.allSettled(result.files.map(row => removeDocumentFile(row.storage_key)));
    const incomplete = cleanup.some(item => item.status === "rejected");
    if (incomplete) console.error("PDF removal incomplete. Run the document audit.");
    return { changed: true, incomplete };
}

module.exports = { renameDocument, queueDocument, remove };
