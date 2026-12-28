const { createHash } = require("node:crypto");
const pool = require("../config/database");

class PostgresRateLimitStore {
    constructor(scope, db = pool) {
        this.prefix = scope + ":";
        this.db = db;
    }

    init({ windowMs }) {
        this.windowMs = windowMs;
    }

    identity(key) {
        return [this.prefix, createHash("sha256").update(this.prefix).update(key).digest()];
    }

    async increment(key) {
        // The conflict row lock serializes increments across all API processes.
        // The window starts at the first request and never slides on subsequent hits.
        const { rows } = await this.db.query(`
            INSERT INTO rate_limit_windows AS w (scope, key_hash, hits, resets_at)
            VALUES ($1, $2, 1, statement_timestamp() + $3 * interval '1 millisecond')
            ON CONFLICT (scope, key_hash) DO UPDATE SET
                hits = CASE WHEN w.resets_at <= statement_timestamp()
                    THEN 1 ELSE w.hits + 1 END,
                resets_at = CASE WHEN w.resets_at <= statement_timestamp()
                    THEN EXCLUDED.resets_at ELSE w.resets_at END
            RETURNING hits AS "totalHits", resets_at AS "resetTime"
        `, [...this.identity(key), this.windowMs]);
        return rows[0];
    }

    async decrement(key, resetTime = null) {
        await this.db.query(`
            UPDATE rate_limit_windows SET hits = hits - 1
            WHERE scope=$1 AND key_hash=$2 AND hits > 0 AND resets_at > now()
              AND ($3::timestamptz IS NULL OR resets_at=$3)
        `, [...this.identity(key), resetTime]);
    }

    async resetKey(key) {
        await this.db.query("DELETE FROM rate_limit_windows WHERE scope=$1 AND key_hash=$2",
            this.identity(key));
    }
}

async function pruneWindows(db = pool) {
    const result = await db.query(`
        WITH expired AS (
            SELECT scope,key_hash FROM rate_limit_windows
            WHERE resets_at <= now() ORDER BY resets_at
            LIMIT 2000 FOR UPDATE SKIP LOCKED
        )
        DELETE FROM rate_limit_windows w USING expired e
        WHERE w.scope=e.scope AND w.key_hash=e.key_hash
    `);
    return result.rowCount;
}

module.exports = { PostgresRateLimitStore, pruneWindows };
