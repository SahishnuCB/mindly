const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { readiness, probeStorage } = require("../services/readiness");
const { configureProxy, productionHeaders } = require("../middleware/production");

const app = express();
configureProxy(app, "127.0.0.1");
app.use(productionHeaders);
let calls = 0;
app.get("/api/ready", readiness(async () => {
    calls++;
    throw new Error("private failure");
}));
app.get("/ok", readiness(async () => {}));
const server = app.listen(0, "127.0.0.1");
after(() => server.close());

test("proxy trust is limited to a single explicit address", () => {
    for (const value of ["true", "1", "0.0.0.0/0", "::"]) {
        assert.throws(() => configureProxy(app, value));
    }
});

test("readiness handles failure without leaking details or amplifying probes", async () => {
    if (!server.listening) await require("node:events").once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port;
    for (let i = 0; i < 2; i++) {
        const response = await fetch(url + "/api/ready");
        assert.equal(response.status, 503);
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.deepEqual(await response.json(), { status: "unavailable" });
    }
    assert.equal(calls, 1);
    const response = await fetch(url + "/ok", { headers: { "X-Forwarded-Proto": "https" } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("strict-transport-security"), /max-age/);
});

test("storage probe removes temporary files and rejects missing directories", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mindly-"));
    await probeStorage(dir);
    assert.deepEqual(await fs.readdir(dir), []);
    await fs.rmdir(dir);
    await assert.rejects(probeStorage(dir), { code: "ENOENT" });
});
