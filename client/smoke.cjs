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
  const cert = await require("selfsigned").generate(
    [{ name: "commonName", value: "localhost" }],
    {
      algorithm: "sha256",
      extensions: [
        {
          name: "subjectAltName",
          altNames: [
            { type: 2, value: "localhost" },
            { type: 7, ip: "127.0.0.1" },
          ],
        },
      ],
    },
  );
  const tls = { cert: cert.cert, key: cert.private };
  const listener = require("node:https")
    .createServer(tls, host)
    .listen(0, "127.0.0.1");
  process.env.NODE_ENV = "production";
  process.env.MAIL_TOKEN_KEY = require("node:crypto")
    .randomBytes(32)
    .toString("hex");
  process.env.SERVE_CLIENT = "true";
  await once(listener, "listening");
  const origin = "https://127.0.0.1:" + listener.address().port;
  process.env.FRONTEND_ORIGIN = origin;
  const schema = "smoke_" + randomUUID().replaceAll("-", "");
  process.env.PGOPTIONS = "-c search_path=" + schema;
  const pool = require("../server/config/database");
  const email = randomUUID() + "@example.test";
  let password = randomUUID();
  let stopMailer,
    mail,
    browser,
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
    mail = await require("./localMail.cjs")(tls, email, origin);
    await require("../server/utils/password").initializePasswordVerification();
    execFileSync(process.execPath, ["scripts/preflight.js"], {
      cwd: path.resolve(__dirname, "../server"),
      windowsHide: true,
      stdio: "inherit",
    });
    host.use(require("../server/app"));

    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || "msedge",
    });
    const page = await browser.newPage({ ignoreHTTPSErrors: true });
    await page.route("**/*", (route) =>
      route
        .request()
        .url()
        .startsWith(origin + "/")
        ? route.continue()
        : route.abort(),
    );
    const health = await page.request.get(origin + "/api/health/ready");
    assert.equal(health.status(), 200);
    assert.ok(health.headers()["strict-transport-security"]);
    page.setDefaultTimeout(10000);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const fill = async () => {
      await page.getByLabel("Email address", { exact: true }).fill(email);
      await page.locator("[name=password]").fill(password);
    };
    const home = await page.goto(origin);
    assert.match(home.headers()["content-security-policy"], /frame-ancestors/);
    await page.locator(".mindly-intro").waitFor({ state: "hidden" });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await page.locator(".cinema-hero").waitFor();
    await expect(page.locator(".mindly-intro")).toHaveCount(0);
    await expect(page.locator(".network-line").first()).toHaveCSS(
      "animation-name",
      "none",
    );
    await button("Explore the example").click();
    await button("Flashcards").click();
    await button("Reveal answer").click();
    await button("Show question").click();
    await button("Back to overview").click();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const signup = page.getByRole("link", { name: "Get started" });
    await signup.focus();
    await page.keyboard.press("Enter");
    await page.getByLabel("Full name").waitFor();
    await page.reload();
    await page.getByLabel("Full name").fill("Reader");
    await fill();
    await expect(page.locator(".auth-bot-private")).toBeVisible();
    await page.locator("[name=confirmPassword]").fill("mismatch");
    await button("Create account").click();
    await page.getByText("Passwords do not match.").waitFor();
    await page.locator("[name=confirmPassword]").fill(password);
    await button("Create account").click();
    await page.getByRole("heading", { name: "Check your email" }).waitFor();
    assert.equal(page.url(), origin + "/check-email");
    await page.reload();
    await expect(page.getByLabel("Email address")).toHaveValue(email);
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(button("Resend verification email")).toBeVisible();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    // Deliver the first attempt before starting the polling loop, then restart delivery.
    const {
      processNext,
      startMailer,
    } = require("../server/services/mailDelivery");
    const verify =
      require("../server/services/emailService").sendVerificationEmail;
    await processNext(pool, (_, email, token) => verify(email, token));
    assert.equal(mail.messages.length, 0);
    assert.equal(
      (await pool.query("SELECT attempts FROM email_outbox")).rows[0].attempts,
      1,
    );
    stopMailer = startMailer(pool);
    await expect.poll(() => mail.messages.length, { timeout: 15000 }).toBe(1);
    await page.getByRole("link", { name: "Log in" }).click();
    await fill();
    await button("Log in").click();
    await page.getByText("Verify your email before you log in.").waitFor();
    await button("Resend verification email").click();
    await page.getByText(/a new link is on its way/).waitFor();
    await expect.poll(() => mail.messages.length).toBe(2);
    assert.notEqual(mail.messages[0], mail.messages[1]);
    await page.goto(mail.messages.at(-1));
    await page.locator("[name=password]").fill(password);
    assert.equal(page.url(), origin + "/");
    await button("Verify email").click();
    await button("Sign out").waitFor();
    await page.reload();
    await button("Sign out").click();
    await page.locator(".cinema-hero").waitFor();
    await page.goto(mail.messages[0]);
    await page.locator("[name=password]").fill(password);
    await button("Verify email").click();
    await page.getByText(/This link has expired/).waitFor();
    await page.getByRole("link", { name: "Log in" }).click();
    await button("Forgot password?").click();
    await button("Send reset link").waitFor();
    await page.reload();
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await button("Send reset link").click();
    await page.getByText(/eligible account exists/).waitFor();
    await expect
      .poll(() => mail.messages.at(-1)?.includes("/reset-password"))
      .toBe(true);
    await page.goto(mail.messages.at(-1));
    password = randomUUID();
    await page.locator("[name=password]").fill(password);
    await button("Reset password").click();
    await page.getByText(/Password reset successfully/).waitFor();
    await fill();
    await button("Log in").click();
    await page.getByPlaceholder("Workspace name").fill("Research");
    const cookie = (await page.context().cookies()).find(
      (item) => item.name === "__Host-mindly_session",
    );
    assert.ok(cookie?.secure && cookie.httpOnly && cookie.sameSite === "Lax");
    await expect.poll(() => mail.messages.length).toBe(4);
    await button("+ Create").click();
    const python = path.resolve(
      __dirname,
      "../worker/.venv",
      process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
    );
    const scan = process.env.MINDLY_SMOKE_SCAN === "1";
    const buffer = execFileSync(python, [
      "-c",
      `
import pymupdf, sys
doc = pymupdf.open()
source = doc.new_page(width=500, height=260)
source.insert_text((40, 60), "A control system uses feedback.\\nA control system uses feedback.", fontsize=18)
if sys.argv[1] == "scan":
    image = source.get_pixmap(dpi=200).tobytes("png")
    doc = pymupdf.open()
    page = doc.new_page(width=500, height=260)
    page.insert_image(page.rect, stream=image)
    assert not page.get_text().strip()
sys.stdout.buffer.write(doc.tobytes(deflate=True))
`,
      scan ? "scan" : "native",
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
    if (scan) {
      await page.getByText("OCR pages · 1").waitFor();
      await expect(page.locator("blockquote").first()).toContainText(
        "Verify against the scan",
      );
    }
    await page.getByRole("button", { name: /uses/ }).click();
    await expect(
      page.getByRole("heading", { name: /Sources.*uses/ }),
    ).toBeVisible();
    await expect(page.locator("blockquote").first()).toContainText(
      "uses feedback",
    );
    if (scan)
      await expect(page.locator("blockquote").first()).toContainText(
        "Page 1 · OCR",
      );
    else
      await expect(page.locator("blockquote").first()).not.toContainText("OCR");
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 800 });
      if (process.env.MINDLY_UI_REVIEW)
        await page.screenshot({
          path: path.join(
            process.env.MINDLY_UI_REVIEW,
            "mindly-review-workspace" + width + ".png",
          ),
          fullPage: true,
        });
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
      await stopMailer();
      await require("./restore.cjs")(pool, schema, directory);
    }
    await page.reload();
    await button("Summary").waitFor();
    await page.getByPlaceholder("Workspace name").fill("Systems");
    await button("Rename selected").click();
    await expect(page.getByRole("option", { name: "Systems" })).toHaveCount(1);
    await button("Sign out").click();
    await page.getByRole("link", { name: "Log in" }).waitFor();
    console.log("Browser, API, PDF extraction and evidence checks passed");
  } finally {
    await browser?.close();
    listener.close();
    await stopMailer?.();
    mail?.close();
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
