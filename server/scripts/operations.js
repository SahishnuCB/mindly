require("dotenv").config({ quiet: true });
const pool = require("../config/database");
const { auditDocuments, queueReport, expireAuth } = require("../services/operations");

async function main() {
    const command = process.argv.slice(2).join(" ");
    let result;
    switch (command) {
        case "status":
            result = await queueReport(pool);
            if (result.expiredLeases || result.oldestReadySeconds > 300) process.exitCode = 2;
            break;
        case "audit":
            result = await auditDocuments(pool);
            if (result.invalid || result.missing || result.unregistered) process.exitCode = 2;
            break;
        case "expire":
        case "expire --apply":
            result = await expireAuth(pool, command === "expire --apply");
            break;
        default:
            throw new Error("Unsupported command");
    }
    console.log(JSON.stringify(result));
}

main().catch(() => {
    console.error("Operation failed. Check configuration, permissions and command (status, audit, expire [--apply]).");
    process.exitCode = 1;
}).finally(() => pool.end());
