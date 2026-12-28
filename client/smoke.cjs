const { chromium, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");

async function smoke() {
  assert.equal(process.env.MINDLY_RUN_LOCAL_DB_TESTS, "1");
  assert.notEqual(process.env.NODE_ENV, "production");
  assert.ok(["localhost", "127.0.0.1"].includes(process.env.PGHOST));
  const express = require("../server/node_modules/express");
  const host = express();
  const listener = host.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const origin = "http://127.0.0.1:" + listener.address().port;
  process.env.FRONTEND_ORIGIN = origin;
  const pool = require("../server/config/database");
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  let browser;
  try {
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
    await page
      .locator("[type=file]")
      .setInputFiles({
        name: "paper.pdf",
        mimeType: "application/pdf",
        buffer,
      });
    const response = page.waitForResponse((r) => r.status() === 202);
    await button("Upload PDF").click();
    const { document } = await (await response).json();
    // Lease only this fixture so unrelated jobs stay untouched.
    const result = await pool.query(
      `UPDATE document_jobs j SET status='processing',attempt_count=1,started_at=now(),lease_token=gen_random_uuid(),lease_expires_at=now()+interval '180 seconds'
      FROM documents d WHERE j.document_id=d.id AND d.id=$1 AND j.status='queued' RETURNING d.storage_key,j.lease_token,j.id`,
      [document.id],
    );
    const job = result.rows[0];
    const runner = require("../server/services/extractionRunner");
    const extraction = await runner.runExtraction(job.storage_key);
    await require("../server/services/documentJobService").completeJob(
      job.id,
      job.lease_token,
      runner.PIPELINE_VERSION,
      extraction,
    );
    await button("Summary").click();
    await page.getByText(/1 pages/).waitFor();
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
    await button("Sign out").click();
    await button("Sign in").waitFor();
    console.log("Browser, API, PDF extraction and evidence checks passed");
  } finally {
    await browser?.close();
    listener.close();
    const files = await pool.query(
      "DELETE FROM documents d USING workspaces w,users u WHERE d.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1 RETURNING storage_key",
      [email],
    );
    for (const file of files.rows)
      await require("../server/config/documentStorage").removeDocumentFile(
        file.storage_key,
      );
    await pool.query("DELETE FROM users WHERE email=$1", [email]);
    await pool.query("DELETE FROM pending_registrations WHERE email=$1", [
      email,
    ]);
    await pool.end();
  }
}
smoke().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
