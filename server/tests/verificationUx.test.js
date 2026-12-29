const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const pool = require("../config/database");
const { issueLink } = require("../utils/mailToken");
const { initializePasswordVerification } = require("../utils/password");

const isolated = process.env.MINDLY_RUN_LOCAL_DB_TESTS === "1" &&
    /^-c search_path=test_[a-f0-9]{32}$/.test(process.env.PGOPTIONS || "");

after(() => pool.end());

test("verification resend, single-use activation, session rotation and expiry", { skip: !isolated }, async t => {
    await initializePasswordVerification();
    const server = require("../app").listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port + "/api/auth/";
    const { frontendOrigin } = require("../config/frontend");
    async function post(path, body, cookie = "") {
        const response = await fetch(base + path, {
            method: "POST",
            headers: { origin: frontendOrigin, "content-type": "application/json", cookie },
            body: JSON.stringify(body),
        });
        return {
            status: response.status,
            body: await response.json(),
            cookie: response.headers.get("set-cookie")?.split(";")[0],
            retry: response.headers.get("retry-after"),
        };
    }
    const links = async email => (await pool.query(`
        SELECT o.id FROM email_outbox o JOIN pending_registrations p
        ON p.token_hash = o.registration_hash WHERE p.email = $1 ORDER BY p.created_at
    `, [email])).rows.map(row => issueLink("verify", row.id).token);
    const email = randomUUID() + "@example.test";
    const password = randomUUID();
    const register = email => post("register", { name: "Reader", email, password });
    const resend = email => post("resend-verification", { email });
    const verify = (token, cookie) => post("verify-email", { token, password }, cookie);
    const other = randomUUID() + "@example.test";

    assert.equal((await resend("bad")).status, 400);
    const unknown = await resend(other);
    assert.equal(unknown.status, 202);
    assert.equal((await links(other)).length, 0);
    assert.equal((await register(email)).status, 202);
    assert.equal((await post("login", { email, password: randomUUID() })).status, 401);
    const pending = await post("login", { email, password });
    assert.equal(pending.body.code, "EMAIL_UNVERIFIED");
    assert.ok(!pending.cookie);
    assert.deepEqual((await resend(email.toUpperCase())).body, unknown.body);
    const [original, replacement] = await links(email);
    assert.ok(original && replacement && original !== replacement);
    const mismatch = await post("verify-email", { token: replacement, password: randomUUID() });
    assert.equal(mismatch.status, 400);
    assert.ok(!mismatch.cookie);

    // Force session persistence to fail in the disposable schema.
    await pool.query("ALTER TABLE user_sessions ADD CONSTRAINT reject_fixture CHECK (false) NOT VALID");
    try {
        const failed = await verify(replacement);
        assert.equal(failed.status, 500);
        assert.ok(!failed.cookie);
        assert.equal((await links(email)).length, 2);
        assert.equal((await pool.query("SELECT id FROM users WHERE email=$1", [email])).rowCount, 0);
    } finally {
        await pool.query("ALTER TABLE user_sessions DROP CONSTRAINT reject_fixture");
    }
    const attempts = await Promise.all([verify(original), verify(replacement)]);
    assert.deepEqual(attempts.map(r => r.status).sort(), [200, 400]);
    const success = attempts.find(r => r.status === 200);
    assert.ok(success.cookie);
    assert.equal(success.body.user.email, email);
    assert.equal((await links(email)).length, 0);
    assert.equal((await verify(original)).body.code, "LINK_UNAVAILABLE");
    assert.deepEqual((await resend(email)).body, unknown.body);
    assert.equal((await links(email)).length, 0);
    assert.equal((await resend(email)).status, 202);
    const limited = await resend(email);
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.retry) > 0);

    await register(other);
    const [expired] = await links(other);
    await pool.query(`UPDATE pending_registrations SET created_at=now()-interval '1 hour',
        expires_at=now()-interval '1 minute' WHERE email=$1`, [other]);
    assert.equal((await verify(expired)).body.code, "LINK_UNAVAILABLE");
    assert.deepEqual((await resend(other)).body, unknown.body);
    assert.equal((await links(other)).length, 1);
    await register(other);
    const rotated = await verify((await links(other)).at(-1), success.cookie);
    assert.equal(rotated.status, 200);
    assert.ok(rotated.cookie && rotated.cookie !== success.cookie);
    const me = cookie => fetch(base + "me", { headers: { cookie } });
    assert.equal((await me(success.cookie)).status, 401);
    assert.equal((await me(rotated.cookie)).status, 200);
    for (let i = 0; i < 3; i++) assert.equal((await resend(randomUUID()+"@example.test")).status, 202);
    assert.equal((await resend(randomUUID()+"@example.test")).status, 429);
});
