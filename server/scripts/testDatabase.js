require("dotenv").config({quiet:true});
const { randomBytes } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const pool = require("../config/database");

async function run() {
    if (process.env.MINDLY_RUN_LOCAL_DB_TESTS !== "1" || process.env.NODE_ENV === "production" ||
        !["localhost","127.0.0.1"].includes(process.env.PGHOST)) {
        throw new Error("Enable local tests on a nonproduction localhost database.");
    }
    const schema = "test_" + randomBytes(16).toString("hex");
    const directory = await fs.mkdtemp(path.join(require("node:os").tmpdir(), "mindly-suite-"));
    const client = await pool.connect();
    try {
        await client.query("CREATE SCHEMA " + schema);
        try {
            await client.query("SET search_path TO " + schema);
            for (const file of (await fs.readdir("migrations")).filter(f => f.endsWith(".sql")).sort()) {
                await client.query(await fs.readFile(path.join("migrations",file),"utf8"));
            }
            const result = spawnSync(process.execPath, ["--test","--test-concurrency=1","tests/*.test.js"], {
                stdio:"inherit", windowsHide:true,
                env: { ...process.env, PGOPTIONS:"-c search_path="+schema,
                    MAIL_TOKEN_KEY:randomBytes(32).toString("hex"), DOCUMENT_STORAGE_DIR:directory },
            });
            process.exitCode = result.status ?? 1;
        } finally {
            await client.query("ROLLBACK");
            await client.query("DROP SCHEMA " + schema + " CASCADE");
        }
    } finally {
        client.release();
        await fs.rmdir(directory);
    }
}
run().catch(error => { console.error(error.message); process.exitCode=1; }).finally(()=>pool.end());
