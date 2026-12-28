const { chromium, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");

async function smoke() {
  assert.equal(process.env.MINDLY_RUN_LOCAL_DB_TESTS, "1");
  assert.notEqual(process.env.NODE_ENV, "production");
  assert.ok(["localhost", "127.0.0.1"].includes(process.env.PGHOST));
  const fs = require("node:fs/promises");
  const directory = await fs.mkdtemp(
    path.join(require("node:os").tmpdir(), "mindly-smoke-"),
  );
  process.env.DOCUMENT_STORAGE_DIR = directory;
  const express = require("../server/node_modules/express");
  const host = express();
  const listener = host.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const origin = "http://127.0.0.1:" + listener.address().port;
  process.env.FRONTEND_ORIGIN = origin;
  const schema = "smoke_" + randomUUID().replaceAll("-", "");
  process.env.PGOPTIONS = "-c search_path=" + schema;
  const pool = require("../server/config/database");
  const email = randomUUID() + "@example.test";
  let password = randomUUID();
  let browser,
    worker,
    created = false;
  try {
    await pool.query("CREATE SCHEMA " + schema);
    created = true;
    assert.equal(
      (await pool.query("SELECT current_schema() AS name")).rows[0].name,
      schema,
    );

    const dir = path.resolve(__dirname, "../server/migrations");
    for (const file of (await fs.readdir(dir))
      .filter((name) => name.endsWith(".sql"))
      .sort()) {
      await pool.query(await fs.readFile(path.join(dir, file), "utf8"));
    }
    let link;
    require("../server/config/mailer").sendMail = async (mail) => {
      assert.equal(mail.to, email);
      link = mail.text.split("\n").find((line) => line.startsWith(origin));
    };
    await require("../server/utils/password").initializePasswordVerification();
    const dist = path.join(__dirname, "dist");
    host.use(express.static(dist));
    host.get(["/verify-email", "/reset-password"], (_, res) =>
      res.sendFile(path.join(dist, "index.html")),
    );
    host.use(require("../server/app"));
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || "msedge",
    });
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const fill = async () => {
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.locator("[name=password]").fill(password);
    };
    await page.goto(origin);
    await button("Create account").click();
    await page.getByLabel("Name").fill("Reader");
    await fill();
    await button("Create account").click();
    await page.getByText(/Registration request received/).waitFor();
    await page.goto(link);
    await page.locator("[name=password]").fill(password);
    assert.equal(page.url(), origin + "/");
    await button("Verify email").click();
    await page.getByText(/Email verified/).waitFor();
    await button("Forgot password?").click();
    await page.getByLabel("Email", { exact: true }).fill(email);
    await button("Send reset link").click();
    await expect.poll(() => link?.includes("/reset-password")).toBe(true);
    await page.goto(link);
    password = randomUUID();
    await page.locator("[name=password]").fill(password);
    await button("Reset password").click();
    await page.getByText(/Password reset successfully/).waitFor();
    await fill();
    await button("Sign in").click();
    await page.getByPlaceholder("Workspace name").fill("Research");
    await button("+ Create").click();
    const python = path.resolve(
      __dirname,
      "../worker/.venv",
      process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
    );
    const buffer = execFileSync(python, [
      "-c",
      "import pymupdf, sys; doc=pymupdf.open(); doc.new_page().insert_text((50,50),'A control system uses feedback. A control system uses feedback.'); sys.stdout.buffer.write(doc.tobytes())",
    ]);
    await page.locator("[type=file]").setInputFiles({
      name: "paper.pdf",
      mimeType: "application/pdf",
      buffer,
    });
    const response = page.waitForResponse((r) => r.status() === 202);
    await button("Upload PDF").click();
    await response;
    worker = spawn(process.execPath, ["workers/documentWorker.js"], {
      cwd: path.resolve(__dirname, "../server"),
      windowsHide: true,
      stdio: "inherit",
    });
    await button("Summary").click({ timeout: 140000 });
    await page.getByText(/1 page ·/).waitFor();
    await page.getByRole("button", { name: /uses/ }).click();
    await expect(page.locator("blockquote").first()).toContainText(
      "uses feedback",
    );
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await page.getByLabel("Find concept").fill("feedback");
    await page.getByLabel("Explore concept").selectOption({ index: 1 });
    await expect(page.locator(".hub")).toContainText("feedback");
    if (process.env.MINDLY_RESTORE_DRILL === "1") {
      assert.match(process.env.PGDATABASE, /^[a-zA-Z0-9_-]+$/);
      const stopped = once(worker, "exit");
      worker.kill();
      await stopped;
      worker = null;
      await require("./restore.cjs")(pool, schema, directory);
    }
    await page.reload();
    await button("Summary").waitFor();
    await page.getByPlaceholder("Workspace name").fill("Systems");
    await button("Rename selected").click();
    await expect(page.getByRole("option", { name: "Systems" })).toHaveCount(1);
    await button("Sign out").click();
    await button("Sign in").waitFor();
    console.log("Browser, API, PDF extraction and evidence checks passed");
  } finally {
    await browser?.close();
    listener.close();
    if (worker && worker.exitCode === null) {
      const stopped = once(worker, "exit");
      worker.kill();
      await stopped;
    }
    try {
      if (created) {
        const table = schema + ".documents";
        if (
          (await pool.query("SELECT to_regclass($1) AS name", [table])).rows[0]
            .name
        ) {
          const files = await pool.query("SELECT storage_key FROM " + table);
          for (const file of files.rows)
            await require("../server/config/documentStorage").removeDocumentFile(
              file.storage_key,
            );
        }
        await pool.query("DROP SCHEMA " + schema + " CASCADE");
      }
    } finally {
      await pool.end();
      await fs.rmdir(directory);
    }
  }
}
smoke().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
