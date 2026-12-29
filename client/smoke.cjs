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
    const style = (selector, property) =>
      page
        .locator(selector)
        .first()
        .evaluate((element, key) => getComputedStyle(element)[key], property);
    const accent = await style(".cinema-copy h1 span", "color");
    const headingFont = await style(".cinema-copy h1", "fontFamily");
    const headerBorder = await style(".polish-header", "borderBottomColor");
    const mask = await style(".network-center-mask", "opacity");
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
    const canvas = await style(".auth-page", "background");
    const radius = await style(".auth-panel", "borderRadius");
    const field = await style(
      ".auth-form input[type=email]",
      "backgroundColor",
    );
    const control = await style(".auth-submit", "borderRadius");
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
    await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    await fill();
    const pendingLogin = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/auth/login") && r.request().method() === "POST",
    );
    await button("Log in").click();
    assert.equal((await pendingLogin).status(), 403);
    await page.getByText("Verify your email before you log in.").waitFor();
    await button("Resend verification email").click();
    await page.getByText(/a new link is on its way/).waitFor();
    await expect.poll(() => mail.messages.length).toBe(2);
    assert.notEqual(mail.messages[0], mail.messages[1]);
    await page.goto(mail.messages.at(-1));
    await page.locator("[name=password]").fill(password);
    assert.equal(page.url(), origin + "/");
    await button("Verify email").click();
    const account = page.locator(".account summary");
    const tab = (name) => page.getByRole("link", { name, exact: true });
    const snapshot = async (name) => {
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (process.env.MINDLY_UI_REVIEW)
        await page.screenshot({
          path: path.join(process.env.MINDLY_UI_REVIEW, name + ".png"),
          fullPage: true,
          animations: "disabled",
        });
    };
    await account.waitFor();
    await page.reload();
    await account.click();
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
    await button("Create Workspace").waitFor();
    await snapshot("empty");
    await button("Create Workspace").click();
    await page.getByLabel("Workspace name", { exact: true }).fill("Research");
    const cookie = (await page.context().cookies()).find(
      (item) => item.name === "__Host-mindly_session",
    );
    assert.ok(cookie?.secure && cookie.httpOnly && cookie.sameSite === "Lax");
    await expect.poll(() => mail.messages.length).toBe(4);
    await button("Create workspace").click();
    await page.locator(".upload-box").waitFor();
    await expect(page.locator(".workspace")).toHaveCSS(
      "background-color",
      "rgb(17, 18, 20)",
    );
    assert.equal(await style(".workspace", "background"), canvas);
    assert.equal(
      await style(".polish-header", "borderBottomColor"),
      headerBorder,
    );
    assert.equal(await style(".network-center-mask", "opacity"), mask);
    assert.equal(await style(".desk h1", "fontFamily"), headingFont);
    assert.equal(await style(".tab-row a[aria-current]", "color"), accent);
    assert.equal(await style(".top-search input", "backgroundColor"), field);
    assert.equal(await style(".upload-box", "borderRadius"), radius);
    assert.equal(await style(".upload-button", "borderRadius"), control);
    assert.equal(await style(".upload-button", "backgroundColor"), accent);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(".network-line").first()).toHaveCSS(
      "animation-name",
      "none",
    );
    await expect(page.locator(".desk")).toHaveCSS("animation-name", "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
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
    const paper = {
      name: "paper.pdf",
      mimeType: "application/pdf",
      buffer,
    };
    await page
      .locator("[type=file]")
      .setInputFiles([
        { ...paper, name: "duplicate.pdf" },
        { ...paper, name: "bad.pdf", buffer: Buffer.from("Invalid content") },
        paper,
      ]);
    let transient = true;
    await page.route("**/documents", (route) => {
      if (transient && route.request().method() === "POST") {
        transient = false;
        return route.fulfill({
          status: 503,
          json: { message: "Temporary failure" },
        });
      }
      return route.fallback();
    });
    await button("Upload 3 PDFs").click();
    await page.getByText("1 of 3 uploaded · 2 unsuccessful").waitFor();
    await page.getByText("Temporary failure").waitFor();
    await button("Upload remaining (1)").click();
    await page.getByText(/already exists in the workspace/).waitFor();
    await page.getByText(/valid PDF header/).waitFor();
    await expect(page.locator(".batch li")).toHaveCount(2);
    await expect(page.locator(".batch")).not.toContainText("paper.pdf");
    await expect(page.locator(".batch")).toContainText("duplicate.pdf");
    await button("Clear list").click();
    await page.locator(".upload-box").evaluate((element, data) => {
      const transfer = new DataTransfer();
      for (const filename of ["second.pdf", "copy.pdf"]) {
        transfer.items.add(
          new File([new Uint8Array(data), "\n"], filename, {
            type: "application/pdf",
          }),
        );
      }
      element.dispatchEvent(
        new DragEvent("drop", { bubbles: true, dataTransfer: transfer }),
      );
    }, Array.from(buffer));
    await button("Upload 2 PDFs").click();
    await page.getByText("1 of 2 uploaded · 1 unsuccessful").waitFor();
    await expect(page.locator(".batch li")).toHaveCount(1);
    await expect(page.locator(".batch")).toContainText("copy.pdf");
    await button("Clear list").click();
    const second = page
      .locator(".documents article")
      .filter({ hasText: "second.pdf" });
    await second.locator("summary").click();
    await second.getByRole("button", { name: "Delete" }).click();
    await button("Cancel").click();
    await second.locator("summary").click();
    await second.getByRole("button", { name: "Delete" }).click();
    await button("Delete document").click();
    await expect(second).toHaveCount(0);
    await pool.query(
      "UPDATE document_jobs SET status='failed', finished_at=now(), error_code='EXTRACTION_TIMEOUT'",
    );
    await button("Refresh").click();
    await page.getByText(/Processing timed out/).waitFor();
    await page.locator(".documents summary").click();
    await button("Retry").click();
    await page.getByText("Queued for processing", { exact: true }).waitFor();
    // Generate fresh, blank PDFs locally. Only the page counts matter.
    const longPdfs = [301, 565].map((count) => ({
      ...paper,
      name: "long-" + count + ".pdf",
      buffer: execFileSync(python, [
        "-c",
        `
import pymupdf,sys
doc=pymupdf.open()
for _ in range(int(sys.argv[1])):
    doc.new_page()
sys.stdout.buffer.write(doc.tobytes(deflate=True))
`,
        String(count),
      ]),
    }));
    await page.locator("[type=file]").setInputFiles(longPdfs);
    await button("Upload 2 PDFs").click();
    await page
      .getByText("2 of 2 uploaded. Check processing status below.")
      .waitFor();
    await expect(page.locator(".batch ul")).toHaveCount(0);
    await expect(page.locator(".file-row .queued")).toHaveCount(3);
    await button("Dismiss").click();
    await expect(page.locator(".batch")).toHaveCount(0);
    worker = spawn(process.execPath, ["workers/documentWorker.js"], {
      cwd: path.resolve(__dirname, "../server"),
      windowsHide: true,
      stdio: "inherit",
    });
    await button("Summary").click({ timeout: 140000 });
    await page.getByText(/1 page ·/).waitFor();
    await expect(page.getByText("Processed", { exact: true })).toHaveCount(1);
    await expect(
      page.getByText("Processing failed", { exact: true }),
    ).toHaveCount(2, { timeout: 30000 });
    await expect(page.getByText(/exceeds the 300-page limit/)).toHaveCount(2);
    await snapshot("processing-results");
    await page.setViewportSize({ width: 320, height: 800 });
    await snapshot("processing-results-mobile");
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const fixture of longPdfs) {
      const row = page.locator(".file-row").filter({ hasText: fixture.name });
      await row.locator("summary").click();
      await row.getByRole("button", { name: "Delete" }).click();
      await button("Delete document").click();
      await expect(row).toHaveCount(0);
    }
    if (scan) {
      await page.getByText("OCR pages · 1").waitFor();
    }
    await snapshot("documents");
    await page.getByLabel("Search documents").fill("no-match");
    await page.getByText(/No PDFs match/).waitFor();
    await page.getByLabel("Search documents").clear();
    await tab("Knowledge Graph").click();
    if (scan)
      await expect(page.locator("blockquote").first()).toContainText(
        "Verify against the scan",
      );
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
    for (const width of [1280, 320, 375]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page
        .getByRole("heading", { name: "Concept graph" })
        .scrollIntoViewIfNeeded();
      await expect(
        page.getByRole("heading", { name: "Concept graph" }),
      ).toBeInViewport();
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
    await expect(page.locator(".hub")).toBeVisible();
    await tab("Documents").click();
    await button("Summary").waitFor();
    await snapshot("documents-mobile");
    await page.getByLabel("Actions for Research").click();
    await button("Rename workspace").click();
    await expect(page.getByRole("dialog")).toHaveCSS("border-radius", radius);
    await expect(page.getByLabel("New workspace name")).toBeFocused();
    await page.getByLabel("New workspace name").fill("Systems");
    await button("Save changes").click();
    await page.getByRole("heading", { name: "Systems" }).waitFor();
    await page.locator(".documents summary").click();
    await button("Rename").click();
    await page.getByLabel("New document name").fill("Lecture");
    await button("Save changes").click();
    await page.locator(".documents").getByText("Lecture.pdf").waitFor();
    if (worker) {
      const accepted = page.waitForResponse(
        (r) => r.url().endsWith("/reprocess") && r.status() === 202,
      );
      await page.locator(".documents summary").click();
      await button("Reprocess").click();
      await accepted;
      await page
        .locator(".documents article")
        .getByText(/queued|processing/i)
        .waitFor();
      await button("Summary").waitFor({ timeout: 140000 });
      await tab("Knowledge Graph").click();
      await expect(page.getByText(/2 concepts · 1 relationship/)).toBeVisible();
    }
    await button("Open navigation").click();
    await page.getByRole("dialog").getByText("New Workspace").click();
    await page
      .getByLabel("Workspace name", { exact: true })
      .fill("Other notes");
    await button("Create workspace").click();
    await page.getByRole("heading", { name: "Other notes" }).waitFor();
    await tab("Workspaces").click();
    await expect(button("New Workspace")).toBeVisible();
    const cards = page.locator(".space-entry");
    await expect(cards).toHaveCount(2);
    await snapshot("library-mobile");
    await button("List view").click();
    await expect(page.locator(".list .space-entry")).toHaveCount(2);
    await snapshot("list-mobile");
    await page.setViewportSize({ width: 1280, height: 800 });
    await snapshot("list");
    await button("New Workspace").click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page
      .getByRole("navigation", { name: "Workspace navigation" })
      .getByText("Systems")
      .click();
    await page.getByRole("heading", { name: "Systems" }).waitFor();
    await tab("All workspaces").click();
    await button("Grid view").click();
    await snapshot("library");
    await page.getByLabel("Search workspaces").fill("SYS");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("1 PDF");
    await expect(cards.first().locator("time")).toHaveCount(1);
    await cards.first().locator("a").click();
    await page.locator(".documents").getByText("Lecture.pdf").waitFor();
    await page.goBack();
    await page.getByLabel("Search workspaces").clear();
    await page.getByLabel("Actions for Systems").click();
    await button("Delete workspace").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete workspace" })
      .click();
    await expect(cards).toHaveCount(1);
    assert.equal((await pool.query("SELECT id FROM documents")).rowCount, 0);
    await account.click();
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
