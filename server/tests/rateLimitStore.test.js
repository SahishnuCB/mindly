const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { Pool } = require("pg");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { PostgresRateLimitStore, pruneWindows } = require("../services/rateLimitStore");

const enabled = process.env.MINDLY_RUN_LOCAL_DB_TESTS === "1" &&
    /^-c search_path=test_[a-f0-9]{32}$/.test(process.env.PGOPTIONS || "");
const pools = [new Pool(), new Pool()];
after(() => Promise.all(pools.map(db => db.end())));

test("concurrent replicas share fixed windows and isolate scopes", {skip:!enabled}, async () => {
    const stores = pools.map(db => new PostgresRateLimitStore("test", db));
    const separate = new PostgresRateLimitStore("other", pools[0]);
    for (const store of [...stores, separate]) store.init({windowMs:60000});
    const key = "reader@example.test";
    const hits = await Promise.all(Array.from({length:40}, (_,i)=>stores[i%2].increment(key)));
    assert.deepEqual(hits.map(r=>r.totalHits).sort((a,b)=>a-b), Array.from({length:40},(_,i)=>i+1));
    assert.equal(new Set(hits.map(r=>r.resetTime.getTime())).size,1);
    assert.equal((await separate.increment(key)).totalHits,1);
    assert.equal((await stores[0].increment("other")).totalHits,1);
    const db = pools[0];
    await db.query("UPDATE rate_limit_windows SET resets_at=now()-interval '1 second' WHERE scope=$1 AND key_hash=$2",
        stores[0].identity(key));
    assert.equal((await stores[1].increment(key)).totalHits,1);
    await stores[0].decrement(key,hits[0].resetTime);
    assert.equal((await stores[1].increment(key)).totalHits,2);
    await stores[0].resetKey(key);
    assert.equal((await stores[1].increment(key)).totalHits,1);
    await db.query("UPDATE rate_limit_windows SET resets_at=now()-interval '1 second' WHERE scope='other:'");
    assert.equal(await pruneWindows(db),1);
    assert.equal((await stores[0].increment(key)).totalHits,2);
});

test("two HTTP servers enforce a combined budget with draft headers", {skip:!enabled}, async t => {
    const urls = [];
    for (const db of pools) {
        const app = express();
        app.use(rateLimit({store:new PostgresRateLimitStore("http",db),limit:2,
            windowMs:60000,standardHeaders:"draft-8",legacyHeaders:false}));
        app.get("/",(_,res)=>res.sendStatus(200));
        const server = app.listen(0,"127.0.0.1");
        t.after(()=>server.close());
        await once(server,"listening");
        urls.push("http://127.0.0.1:"+server.address().port);
    }
    const responses = await Promise.all([0,1,0,1].map(i=>fetch(urls[i])));
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,200,429,429]);
    for (const response of responses) {
        assert.ok(response.headers.has("ratelimit"));
        if (response.status===429) assert.ok(Number(response.headers.get("retry-after"))>0);
        await response.text();
    }
});

test("the account limiter refunds successes and retains failed attempts", {skip:!enabled}, async t => {
    const { loginAccountLimiter } = require("../middleware/authRateLimiter");
    const pool = require("../config/database");
    t.after(()=>pool.end());
    const app = express();
    app.use(express.json());
    app.post("/",loginAccountLimiter,(req,res)=>res.sendStatus(200));
    app.post("/denied",loginAccountLimiter,(req,res)=>res.sendStatus(401));
    const server = app.listen(0,"127.0.0.1");
    t.after(()=>server.close());
    await once(server,"listening");
    const url = "http://127.0.0.1:"+server.address().port;
    const email = "limiter@example.test";
    const request = async path => {
        const response = await fetch(url+path,{method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({email,password:"example password for tests"})});
        await response.text();
        return response.status;
    };
    assert.equal(await request("/"),200);
    const key = require("node:crypto").createHash("sha256").update(email).digest("hex");
    const identity = new PostgresRateLimitStore("loginAccountLimiter").identity(key);
    let hits;
    for (let i=0;i<100;i++) {
        const result = await pool.query("SELECT hits FROM rate_limit_windows WHERE scope=$1 AND key_hash=$2",identity);
        hits = result.rows[0]?.hits;
        if (hits===0) break;
        await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.equal(hits,0);
    for (let i=0;i<10;i++) assert.equal(await request("/denied"),401);
    assert.equal(await request("/denied"),429);
});
