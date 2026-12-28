require("dotenv").config({ quiet: true });
const pool = require("../config/database");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

let stage = "configuration";
async function check() {
    if (process.env.NODE_ENV !== "production") throw new Error();
    require("../app");
    stage = "database and storage";
    await require("../services/readiness").checkDependencies();
    stage = "Python extraction dependencies";
    const worker = path.resolve(__dirname, "../../worker");
    const python = path.join(worker, ".venv",
        process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
    execFileSync(python, ["-c", "import extract_text, extract_concepts, process_text, ocr; ocr.check_ocr()"], {
        cwd: worker, timeout: 60000, windowsHide: true, stdio: "ignore",
        env: require("../services/extractionRunner").createWorkerEnvironment(),
    });
    console.log("Production preflight passed. SMTP delivery and proxy routing require separate checks.");
}

check().catch(() => {
    console.error("Production preflight failed during " + stage + ".");
    process.exitCode = 1;
}).finally(() => pool.end());
