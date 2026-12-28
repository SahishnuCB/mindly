const { test } = require("node:test");
const assert = require("node:assert/strict");
const { validateProduction } = require("../config/production");
const { deliver } = require("../services/mailDelivery");

test("production checks required settings without printing their values", () => {
    const config = {
        NODE_ENV:"production", PGHOST:"localhost", PGDATABASE:"test", PGUSER:"test",
        FRONTEND_ORIGIN:"https://example.test", SMTP_HOST:"localhost", SMTP_PORT:"465",
        SMTP_USER:"test", SMTP_PASSWORD:"test", MAIL_FROM:"test@example.test",
        DOCUMENT_STORAGE_DIR:__dirname,
    };
    validateProduction(config);
    for (const patch of [{SMTP_USER:""}, {MAIL_FROM:"invalid"}, {PORT:"0"},
        {DOCUMENT_STORAGE_DIR:"relative"}, {SERVE_CLIENT:"yes"}, {BIND_HOST:"invalid"}]) {
        assert.throws(() => validateProduction({...config,...patch}));
    }
});

test("temporary mail rejection backs off, succeeds or stops after three attempts", async () => {
    for (const failures of [1,2,3]) {
        const waits = [];
        let attempts = 0;
        const result = deliver({async sendMail() {
            if (++attempts <= failures) throw Object.assign(new Error("busy"), {responseCode:451});
            return "sent";
        }}, {}, ms => waits.push(ms));
        if (failures === 3) await assert.rejects(result, /busy/);
        else assert.equal(await result, "sent");
        assert.deepEqual(waits, [500,2000].slice(0, failures));
    }
});

test("permanent and ambiguous mail failures are not replayed", async () => {
    for (const responseCode of [550,undefined]) {
        const sendMail = async () => { throw Object.assign(new Error("failed"), {responseCode}); };
        await assert.rejects(deliver({sendMail}, {}, () => assert.fail()), /failed/);
    }
});
