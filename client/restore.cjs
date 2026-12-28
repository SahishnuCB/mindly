const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");

// Only called with the random, freshly migrated smoke schema and private test directory.
module.exports = async function restore(pool, schema, directory) {
  assert.match(schema, /^smoke_[a-f0-9]{32}$/);
  assert.equal(
    (await pool.query("SELECT current_schema() AS name")).rows[0].name,
    schema,
  );
  const {
    auditDocuments,
    queueReport,
    expireAuth,
  } = require("../server/services/operations");
  const good = { checked: 1, missing: 0, invalid: 0, unregistered: 0 };
  assert.deepEqual(await auditDocuments(pool), good);
  assert.equal((await queueReport(pool)).queued, 0);
  await pool.query(`INSERT INTO user_sessions (token_hash,user_id,created_at,expires_at)
      SELECT sha256(gen_random_uuid()::text::bytea),id,now()-interval '2 days',now()-interval '1 day' FROM users`);
  assert.equal((await expireAuth(pool, false)).user_sessions, 1);
  assert.equal((await expireAuth(pool, true)).user_sessions, 1);
  assert.equal((await expireAuth(pool, false)).user_sessions, 0);
  const [entry] = await fs.readdir(directory);
  const file = path.join(directory, entry);
  const pdf = await fs.readFile(file);
  const archive = execFileSync("pg_dump", ["-w", "-Fc", "--schema", schema], {
    windowsHide: true,
  });
  await fs.writeFile(file, Buffer.alloc(pdf.length));
  assert.equal((await auditDocuments(pool)).invalid, 1);
  await fs.rename(file, file + ".unregistered.pdf");
  assert.deepEqual(await auditDocuments(pool), {
    ...good,
    missing: 1,
    unregistered: 1,
  });
  await fs.unlink(file + ".unregistered.pdf");
  const original = schema + "_original";
  await pool.query("ALTER SCHEMA " + schema + " RENAME TO " + original);
  try {
    execFileSync(
      "pg_restore",
      [
        "-w",
        "--single-transaction",
        "--no-owner",
        "--no-acl",
        "-d",
        process.env.PGDATABASE,
      ],
      { input: archive, windowsHide: true },
    );
    await fs.writeFile(file, pdf, { flag: "wx" });
    assert.deepEqual(await auditDocuments(pool), good);
    assert.ok(
      (await pool.query("SELECT id FROM workspace_relationships")).rowCount,
    );
    console.log("Queue, expiry, file audit and isolated restore passed");
  } finally {
    await pool.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
    await pool.query("ALTER SCHEMA " + original + " RENAME TO " + schema);
  }
};
