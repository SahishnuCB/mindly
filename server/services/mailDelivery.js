const { issueLink } = require("../utils/mailToken");

async function claim(db) {
    const result = await db.query(`
        WITH candidate AS (
            SELECT id FROM email_outbox
            WHERE NOT failed AND available_at <= now() AND expires_at > now()
              AND attempts < 6
            ORDER BY available_at, id
            LIMIT 1 FOR UPDATE SKIP LOCKED
        )
        UPDATE email_outbox o SET lease=gen_random_uuid(),
            available_at=now()+interval '3 minutes', attempts=attempts+1
        FROM candidate c WHERE o.id=c.id RETURNING o.*`);
    return result.rows[0];
}

async function recipient(db, job) {
    const query = {
        verify: "SELECT email FROM pending_registrations WHERE token_hash=$1 AND expires_at>now()",
        reset: `SELECT email FROM users u JOIN password_reset_tokens t ON u.id=t.user_id
            WHERE u.id=$1 AND t.token_hash=$2 AND t.expires_at>now()`,
        changed: "SELECT email FROM users WHERE id=$1",
    };
    const params = job.kind === "verify" ? [job.registration_hash] : [job.user_id];
    if (job.kind === "reset") params.push(job.reset_hash);
    return (await db.query(query[job.kind], params)).rows[0]?.email;
}

function transient(error) {
    if (Number.isInteger(error.responseCode)) {
        return error.responseCode >= 400 && error.responseCode < 500;
    }
    return ["ECONNREFUSED", "EDNS", "EAI_AGAIN"].includes(error.code) ||
        (error.command === "CONN" && ["ETIMEDOUT", "ESOCKET"].includes(error.code));
}

async function processNext(db, send) {
    const job = await claim(db);
    if (!job) return false;
    const identity = [job.id, job.lease];
    const email = await recipient(db, job);
    if (email) {
        const link = job.kind === "changed" ? null : issueLink(job.kind, job.id);
        if (link && !link.tokenHash.equals(job.registration_hash ?? job.reset_hash)) {
            // Do not send a broken link when replicas have inconsistent keys.
            throw new Error("Mail key mismatch");
        }
        try {
            await send(job.kind, email, link?.token);
        } catch (error) {
            const failed = !transient(error) || job.attempts >= 6;
            const delay = [1, 10, 60, 180, 300, 0][job.attempts - 1];
            await db.query(`
                UPDATE email_outbox SET lease=NULL, failed=$3,
                    available_at=now()+$4 * interval '1 second'
                WHERE id=$1 AND lease=$2`, [...identity, failed, delay]);
            console.error(failed ? "Email delivery failed." : "Email retry scheduled.");
            return true;
        }
    }
    // Consumed or superseded tokens are discarded without delivery.
    await db.query("DELETE FROM email_outbox WHERE id=$1 AND lease=$2", identity);
    return true;
}

function startMailer(db) {
    const service = require("./emailService");
    const handlers = {
        verify: service.sendVerificationEmail,
        reset: service.sendPasswordResetEmail,
        changed: service.sendPasswordChangedEmail,
    };
    let stopped = false;
    let wake;
    const loop = (async () => {
        let cleanupAt = 0;
        while (!stopped) {
            try {
                if (Date.now() >= cleanupAt) {
                    await db.query("DELETE FROM email_outbox WHERE expires_at <= now()");
                    cleanupAt = Date.now() + 60000;
                }
                if (await processNext(db, (kind, ...args) => handlers[kind](...args))) continue;
            } catch {
                console.error("Mail queue unavailable. Check database and mail key configuration.");
            }
            if (!stopped) await new Promise(resolve => {
                const timer = setTimeout(resolve, 1000);
                wake = () => { clearTimeout(timer); resolve(); };
            });
        }
    })();
    return () => { stopped = true; wake?.(); return loop; };
}

module.exports = { processNext, startMailer, transient };
