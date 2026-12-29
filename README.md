# Mindly

Mindly turns English PDFs into searchable concept graphs. Choose a workspace, upload a paper and select a concept to explore its neighbors. Select an arrow to see the passages supporting that relationship. Relationships are inferred from language and can be wrong.

## Managing a library

Open All workspaces to search by name or switch between cards and a list. Select New Workspace to create one. Use the three-dot menu on a card or beside the workspace name to rename or delete it. The sidebar also links to recently updated workspaces. On mobile, open the navigation menu beside the Mindly logo. Sign out from the account menu.

Select a workspace to open Documents. Use the breadcrumb to return to the library or open Knowledge Graph to explore concepts and sources. The search field filters the current view by workspace, document or concept name. Both workspace views have their own URLs and support browser history.

Choose or drop several PDFs in Documents, then upload. Files are submitted individually and checked for identical content in that workspace. Successful transfers collapse into a dismissible count. Failed and unsent items stay visible. Clear list dismisses those results without removing uploaded documents. Use Upload remaining for temporary failures or after waiting for the rate limit to reset.

Uploaded means the PDF was stored and queued. Wait for **Processed** before using the graph. If processing fails, read the guidance below the filename. A PDF can fit under the upload size limit and still exceed the worker’s 300-page limit. Split long books into smaller chapters and upload them to the same workspace. The worker checks page count before reading text or running OCR to bound processing work. Text, sentence, timeout and output limits still apply to each part.

Each PDF shows its processing state. Open its three-dot menu to rename, delete, retry a failure or reprocess a completed file. Uploads, retries and reprocessing share a budget of 20 requests per user per 15 minutes. Reprocessing keeps previous graph evidence until a successful replacement. Deletion requires confirmation and is blocked during active processing. Deleting a workspace removes its documents. After a cleanup warning or interrupted deletion, run the document audit described in docs/operations.md to check for unregistered private files.

## Local setup

Tested on Windows with Node 24, npm, Python 3.14 and PostgreSQL. Install PostgreSQL with psql and start a local SMTP catcher such as Mailpit on 127.0.0.1 port 1025. Use a dedicated local database and role with permission to create tables. From the repository root in PowerShell on a fresh checkout run

```powershell
npm ci --prefix server
npm ci --prefix client
py -3.14 -m venv worker/.venv
worker/.venv/Scripts/python.exe -m pip install -r worker/requirements.txt
worker/.venv/Scripts/python.exe worker/install_ocr.py
Copy-Item server/.env.example server/.env
```

For an existing worker run just the install_ocr.py command with its virtual environment. This downloads the English model from [Tesseract tessdata_fast 4.1.0](https://github.com/tesseract-ocr/tessdata_fast/tree/4.1.0), verifies its SHA-256 digest and installs it under worker/.venv/share/tessdata. For offline setup copy the matching eng.traineddata there before running the installer. Recognition runs locally inside PyMuPDF with no runtime downloads or external OCR service.

On Unix use python3 to create the environment and worker/.venv/bin/python for pip. Keep this environment path because the Node worker resolves it directly.

Set the PostgreSQL connection and mail settings in server/.env. Generate MAIL_TOKEN_KEY once with a password manager or a local cryptographic generator (32 random bytes encoded as 64 hex characters). Set the same secret on each API instance. Keep that file private. The defaults expect database mindly and role mindly_app. Apply migrations once in numeric order to an empty database. Adapt the connection arguments to match your settings. psql prompts separately for credentials.

```powershell
Get-ChildItem server/migrations/*.sql | Sort-Object Name | ForEach-Object {
    psql -h localhost -U mindly_app -d mindly -v ON_ERROR_STOP=1 -f $_.FullName
    if ($LASTEXITCODE) { throw "Migration failed" }
}
```

For existing databases apply only missing migrations. Upgrading from migration 008 requires 009_email_outbox.sql and 010_shared_rate_limits.sql in order, plus MAIL_TOKEN_KEY before API startup. See [graph setup](docs/graph-api.md) for historical extractions.

Run each command in its own terminal at the repository root.

```powershell
npm --prefix server start
npm --prefix server run worker
npm --prefix client run dev
```

Open http://localhost:5173 and create an account. On the check-email page, follow the instructions to open the verification link in the local mail catcher and enter your registration password. This signs you in automatically. Each link lasts 30 minutes. You can resend while registration is active (3 requests per email per 30 minutes and 10 per IP per 15 minutes). Sign up again if the registration has expired. The frontend origin must exactly match FRONTEND_ORIGIN. The development API defaults to http://localhost:5000/api. Override VITE_API_BASE_URL at build time if needed.

Use unlocked PDFs under 10 MB with selectable text, clear printed English scans, or a mixture of both. Check OCR-labelled quotations against the original. Long scans may exceed the 120-second extraction limit. Split them into shorter PDFs. Limits include 300 pages and one million extracted characters per file, 100 documents and 250 MB per account. If a file stays queued, check the worker terminal, database settings and shared storage. Refresh the library after restarting services.

## Verification

From the root with dependencies installed run

```powershell
Push-Location worker
.venv/Scripts/python.exe -m unittest discover -s tests
Pop-Location
Push-Location server
$env:MINDLY_RUN_LOCAL_DB_TESTS='1'
node scripts/testDatabase.js
Pop-Location
Push-Location client
node --test api.test.js
npm run lint
npm run build
node --env-file=../server/.env smoke.cjs
$env:MINDLY_SMOKE_SCAN='1'
node --env-file=../server/.env smoke.cjs
Remove-Item Env:MINDLY_SMOKE_SCAN
Remove-Item Env:MINDLY_RUN_LOCAL_DB_TESTS
Pop-Location
```

Use a nonproduction local test database. The database test runner creates, migrates and removes a disposable schema and uses an ephemeral mail key. The browser test requires permission to create a disposable PostgreSQL schema and installed Microsoft Edge or BROWSER_CHANNEL=chrome with Chrome installed. It runs migrations and preflight, starts a temporary HTTPS API, authenticated TLS SMTP receiver and worker, generates a PDF, checks evidence and removes test data. The isolated test process switches to production mode after checking the local database guard. The browser accepts the ephemeral test certificate and blocks off-origin page requests. No external mail delivery is tested.

## Deployment checklist

- For a single origin, build the client and set SERVE_CLIENT=true on the API to serve the build and account links. Alternatively serve client/dist separately with SPA fallback for /verify-email and /reset-password and proxy /api to Express before the fallback. Production builds default to same-origin /api.
- Set NODE_ENV=production, an HTTPS FRONTEND_ORIGIN, authenticated SMTP and private PostgreSQL settings. Verify real email delivery and cookie behavior in staging.
- Supervise the API and worker separately. Set DOCUMENT_STORAGE_DIR to an existing absolute private directory on the same persistent volume for both. Back up files and database together and test restoration.
- Monitor queue age, disk space and extraction failures. Rate limits and email retries use PostgreSQL. Configure every replica with the same database and MAIL_TOKEN_KEY. Define retention and orphan cleanup before accepting external uploads.

See the [production runbook](docs/operations.md) for preflight, proxy configuration, monitoring, expiry, restore and rollback. See [authentication](docs/auth-api.md), [workspaces](docs/workspace-api.md), [documents](docs/document-api.md), [graphs](docs/graph-api.md), [roadmap](ROADMAP.md) and [progress](PROGRESS.md).
