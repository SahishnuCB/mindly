const { test } = require("node:test");
const assert = require("node:assert/strict");
const { validateProduction } = require("../config/production");
const { transient } = require("../services/mailDelivery");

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

test("mail retry classification excludes permanent and ambiguous errors", () => {
    assert.ok(transient({responseCode:451}));
    assert.ok(transient({code:"ECONNREFUSED"}));
    assert.ok(!transient({responseCode:550}));
    assert.ok(!transient({code:"ETIMEDOUT",command:"DATA"}));
});
