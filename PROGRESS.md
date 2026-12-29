# Mindly progress

## Product milestone 2 — Workspace and document management

Final review changes. Successful transfers collapse into a count, failed uploads remain visible, and the document list distinguishes queued, retrying, processing, processed and failed jobs. The worker’s error codes now have specific guidance. Verified a recorded page-limit failure against local PDF metadata without reprocessing the original. The guard runs before text extraction and OCR. Kept the 300-page cap and all resource limits. A generated 300-page text PDF passed the extraction boundary and 301 pages triggered PAGE_LIMIT_EXCEEDED.

Final verification passed 26 server, 13 worker and four client tests, lint, build and both native and scanned Edge workflows. Synthetic 301- and 565-page PDFs were accepted as a batch, collapsed to a transfer notification and then displayed individual processing failures with split guidance. Mixed batches retained failed rows. Inspected desktop and phone processing views. The owner authorized committing and pushing milestone 2 after these checks. Milestone 3 remains on hold until explicit approval.

### Earlier milestone 2 review history

Authenticated layout review. Added a persistent desktop sidebar, mobile drawer, account menu, contextual search and a grid/list library with recent workspaces, dates, counts and creation dialog. Documents and Knowledge Graph have separate routes and a breadcrumb. Graph evidence sits alongside the map on wide screens. Reused the theme and reduced constellation intensity only inside the authenticated shell. No changes to landing or authentication components in this pass.

The first browser run caught a missing /check-email entry in the Express client route list. Restored the route and verified reloads. Final native and scanned browser journeys passed with the new navigation, menu actions, PDF batch operations, browser history and graph evidence. Checked screenshots at desktop and phone widths. The same five public reference screens matched earlier measurements at both widths. Server 26/26, worker 13/13, client 2/2, lint and build passed. Local readiness and mail checks succeeded. The latest read-only audit found four registered PDFs and no discrepancies. The previous review recorded seven. These counts describe separate snapshots. Browser tests use disposable schemas and separate temporary PDF directories. Awaiting owner approval before any commit or milestone 3 work.

Visual review follow-up. AGENTS.md now establishes the post-intro landing and authentication screens as the references. Shared theme variables and the SiteHeader, Panel and PrimaryButton components align workspace cards, PDF controls, dialogs, graphs and evidence with those screens. No backend changes in this visual pass. Owner review remains pending.

Before and after measurements matched for selected computed styles and geometry on home, login, signup, forgot-password and check-email at 375 and 1280 px. The first native run timed out during pending login. Added a wait for the login heading and a check for the expected 403 response. Native and scanned browser runs then passed, including theme comparisons, reduced motion, dialog focus, batch and document workflows, and widths of 320, 375 and 1280 px. Rechecked 26 server, 13 worker and two client tests, lint, production build and seven-file audit successfully.

Authentication commit c9ab6e1 was pushed to feature/workspace-graph after owner approval. Workspace and document changes remain uncommitted. The existing authenticated PDF endpoint accepts independent files in sequence. Per-file results preserve successes and allow retry of transient failures. The shared processing budget also applies to manual retry and reprocessing. No schema changes or new dependencies.

Passed 26 server tests in a disposable schema, 13 worker tests, two client tests, lint and the production build. Expanded coverage includes ownership, queue races, file removal and shared graph evidence. Native and scanned Edge workflows passed with file selection, multi-file drop, invalid and duplicate content, a simulated temporary upload failure, retry of a failed job, reprocessing, search, rename, cancellation and deletion. Verified the graph and horizontal fit at 320, 375 and 1280 pixels. Adjusted mobile controls after screenshot review.

API and worker reloaded locally with idle queues. Frontend, readiness and inbox returned HTTP 200. The read-only local PDF audit checked seven files with zero missing, invalid or unregistered. Database removal commits before file cleanup. Interrupted cleanup can leave an unregistered file for operator audit. No public deployment. Waiting for visual and functional review before committing milestone 2.

## Product milestone 1 — Authentication UX

Reviewed the technical review, design instructions, roadmap and progress at 0e4a515. Branch matched origin after fetch. Reuse existing session, outbox and PostgreSQL limiter infrastructure. No deployment or commit. Milestones 2–6 are planning only.

Registration now opens /check-email in the restored auth layout. Login shows verification instructions only after the pending password matches. POST /api/auth/resend-verification gives a neutral response for valid addresses and queues a fresh link for the latest active registration without cancelling earlier links. PostgreSQL limits requests to 3 per normalized email per 30 minutes and 10 per IP per 15 minutes. Expired registrations require a fresh signup. Successful verification consumes pending links, rotates the browser session and activates the account in one database transaction. No migration or new dependencies.

Passed 26 server tests in a disposable PostgreSQL schema, 13 worker tests, two client tests, lint and the production build. Forced session insertion failure verified rollback. Concurrent verification produced one session. The first browser run raced the logout redirect. After waiting for the landing screen, both native and scanned Edge workflows passed with isolated HTTPS, SMTP retry, mobile width check at 320 px, resend, automatic sign-in, reload, rejected link reuse, recovery and graph evidence. Local signup, check-email page, API readiness and inbox returned HTTP 200 after the API restart. Owner approved the authentication UX and visuals for commit.

## Historical release work

Baseline on feature/workspace-graph at ade697d matched origin. No existing roadmap. Express already mounts authenticated workspace routes and persists graph data transactionally. React calls an unmounted route, logs document text and never renders its graph. The root README lacks setup instructions.

Baseline passed 15 Node tests including local PostgreSQL and six Python tests from worker. Next follow ROADMAP.md in order.

Milestone 1 implemented session flows, workspace creation and renaming, uploads, job polling and summaries. Client build, lint and two request tests passed. Browser verification pending.

Milestone 2 implemented focused directional exploration with search, paging and source quotes. Built and linted. Edge smoke passed at 375 and 1280 pixels with real API, PostgreSQL, generated PDF and Python. Mail was captured in memory and the test leased its own job. Next verify the queue loop in isolation and document setup.

Milestone 3 passed locally. The final browser test runs all eight migrations in a generated schema and starts the standalone queue worker. Edge verified registration, email verification, password recovery, login, workspace creation, PDF processing, relationship evidence, concept filtering, session restoration, rename and logout. Checked graph overflow at 375 and 1280 pixels. Final checks passed 15 server tests, six worker tests, two client tests, browser smoke, lint and production build.

Remaining deployment work requires a target environment. Verify SMTP delivery, HTTPS proxy configuration, storage backups, retention and operational monitoring. The test intercepts mail. No public deployment was performed. See README.md for setup and known limitations.

Milestone 4 added GET /api/health/ready for database tables and a storage write check, production response headers, explicit single-proxy trust and a bounded shutdown handler. All 18 server tests passed and a direct local dependency probe succeeded. OS signal handling requires a supervisor rehearsal. Next verify operational checks and restore.

Milestone 5 added aggregate queue and disk reporting, a read-only PDF audit, dry-run authentication expiry and optional isolated restore coverage. The first synthetic session failed its length constraint. The corrected test passed pg_dump and pg_restore, corruption and missing-file detection, expiry and graph recovery. Local read-only status and audit found no queue backlog or mismatched PDFs. No existing authentication records or uploads were removed. See docs/operations.md. Next exercise loopback SMTP and production browser policy.

Milestone 6 added optional same-origin client serving, production configuration checks, preflight and bounded SMTP retries. The first loopback SMTP test stalled on the wrapper event. Its process and empty test fixtures were cleaned up and the corrected transport passed. Edge exercised local HTTPS, secure cookie flags, headers, authenticated TLS mail including a temporary rejection, PDF extraction and the restore drill. Production preflight passed. Server tests 21/21, Python 6/6, client 2/2, build and lint passed.

No public deployment or provider selection. Remaining checks require an approved target for real proxy and certificate validation, external inbox delivery, supervisor shutdown, backup retention and alert routing. Current limits include process-local rate limits and non-durable mail retries. See docs/operations.md.

Milestone 7 implemented transactional email delivery with expiring leases, bounded retries and no raw link tokens in PostgreSQL. Migration 009 and a stable shared MAIL_TOKEN_KEY are required. All 21 server tests passed in an isolated schema, including process exit, stale links and competing consumers. The local TLS SMTP browser test retried a 451 and completed the PDF and restore workflow. Client lint passed. No existing database was migrated. Next implement shared rate limits.

Milestone 8 moved all eight rate limits to PostgreSQL fixed windows with scoped hashes and bounded cleanup. Existing limits and response headers remain in place. All 24 server tests passed, including 40 concurrent increments, cross-server HTTP enforcement, expiry, scope isolation, cleanup and successful login refunds. Preflight, HTTPS, TLS SMTP retry, PDF processing and isolated backup restoration passed with both new migrations. No external deployment or changes to existing database tables. Apply 009 and 010 and configure MAIL_TOKEN_KEY for existing installations.

Local upgrade verification after milestone 8

A private PostgreSQL snapshot and matching PDF copies were verified before applying migrations 009 and 010 in one transaction. The local API loaded its new shared key from ignored configuration. A loopback browser run against the upgraded schema exercised registration, email verification, login, workspace creation, PDF processing, evidence, reload and logout. A temporary SMTP receiver captured test mail locally. Fixture cleanup left all original table counts unchanged and the PDF audit passed.

The isolated HTTPS and TLS SMTP retry test, preflight, restore rehearsal, 24 server tests, six Python tests, two client tests, lint and production build passed. No application fixes were needed. Other installations still require the migration and secret setup described in README.md.

Milestone 9 added automatic English OCR for image pages without selectable text or with only a page label. The worker uses PyMuPDF's embedded Tesseract and locally installed, checksum-verified language data. Pipeline v4 marks OCR pages and labels concept and relationship evidence. No schema migration or automatic reprocessing of old uploads.

Passed 13 Python, 25 server and two client tests, lint, build, fresh model installation, production preflight and both native and image-only Edge workflows. The first image fixture exceeded Node's default output buffer. PDF compression fixed the fixture. The scan workflow also passed isolated restore. The sample was generated from clear printed text. Handwriting, skew, selectable watermarks and the existing 120-second timeout remain limitations. No public deployment.

The owner approved the frontend restoration based on 9e25306. The original landing and authentication components now work with the current API, workspace, graph and OCR evidence viewer. Preserve this design under AGENTS.md. Verification passed 25 server tests, 13 Python tests, two client tests, lint, build and native and scanned PDF browser workflows.
