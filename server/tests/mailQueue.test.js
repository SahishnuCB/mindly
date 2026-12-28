const {test, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const pool = require("../config/database");
const {processNext} = require("../services/mailDelivery");
const {createPasswordReset} = require("../services/passwordResetService");

const isolated = process.env.MINDLY_RUN_LOCAL_DB_TESTS === "1" &&
    /^-c search_path=test_[a-f0-9]{32}$/.test(process.env.PGOPTIONS || "");

test("mail retries recover expired leases, serialize claims and discard replaced links", {skip:!isolated}, async () => {
    const email = randomUUID()+"@example.test";
    const {rows:[user]} = await pool.query(`INSERT INTO users(name,email,password_hash,email_verified_at)
        VALUES ('Reader',$1,'fixture',now()) RETURNING id`, [email]);
    try {
        const original = await createPasswordReset(email);
        const current = await createPasswordReset(email);
        // The process that records the rejection exits before the next claim.
        require("node:child_process").execFileSync(process.execPath, ["-e", `
            const pool = require("./config/database");
            const { processNext } = require("./services/mailDelivery");
            const reject = async () => { throw Object.assign(new Error("busy"),{responseCode:451}); };
            (async () => {
                await processNext(pool,reject);
                await processNext(pool,reject);
            })().finally(()=>pool.end());
        `], {windowsHide:true});
        const {rows:[job]} = await pool.query("SELECT * FROM email_outbox WHERE user_id=$1",[user.id]);
        assert.equal(job.attempts,1);
        assert.equal(job.failed,false);
        assert.notEqual(original.token,current.token);
        assert.ok(!JSON.stringify(job).includes(current.token));
        await pool.query("UPDATE email_outbox SET available_at=now(),lease=gen_random_uuid() WHERE id=$1",[job.id]);
        const sent=[];
        const send=async (...args)=>sent.push(args);
        await Promise.all([processNext(pool,send),processNext(pool,send)]);
        assert.equal(sent.length,1);
        assert.equal(sent[0][1],email);
        assert.equal(sent[0][2],current.token);
        assert.equal((await pool.query("SELECT * FROM email_outbox WHERE user_id=$1",[user.id])).rowCount,0);
    } finally {
        await pool.query("DELETE FROM users WHERE id=$1",[user.id]);
    }
});
after(()=>pool.end());
