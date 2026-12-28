# Operations

Run from server with the API's database and storage settings. Use an absolute DOCUMENT_STORAGE_DIR for a shared private volume. Otherwise files live in server/storage/documents. Restrict the directory to the API and worker accounts. Never serve it as static content.

## Checks

- GET /api/health checks process liveness. GET /api/health/ready checks database table access and temporary file creation, write and removal. Results are cached for three seconds. Set a timeout on probes. A 503 should stop traffic until dependencies recover.
- Run `node scripts/operations.js status` on a schedule. JSON reports job counts, recent failures, age of the oldest eligible job, expired leases and available bytes. Exit 2 means an expired lease or a queue delay above five minutes. Check worker logs and Python dependencies. Investigate rising failures and falling free space separately.
- Run `node scripts/operations.js audit` after backups or restores with writes paused. This streams all registered PDFs and compares size, header and digest. Exit 2 indicates missing, invalid or unregistered PDFs. A concurrent upload may appear unregistered. Repeat after quiescing uploads. Investigate against the last known good backup. The audit never removes PDFs.
- Run `node scripts/operations.js expire` for counts of expired authentication rows. Add `--apply` only for intentional cleanup. It deletes expired sessions, reset tokens and pending registrations. It leaves users, documents and graphs intact. Commands exit 1 on operational errors.

## Backup and recovery

1. Drain requests and stop writers, including the worker after it finishes its current job. Confirm no processing jobs remain. Record the commit, migration level and time.
2. With matching PostgreSQL tools and standard PG environment variables, run `pg_dump -Fc -f <private-archive>`. Copy the private document volume at the same checkpoint. Store both under access control with encryption and separately managed secrets. Keep all copies outside the checkout.
3. Restore only into a fresh isolated database with `pg_restore --exit-on-error --single-transaction --no-owner --no-acl -d <empty-database> <private-archive>`. Restore PDFs to a fresh private directory. Set roles, grants and directory permissions before starting services. Keep outbound mail disabled in drills.
4. Point an isolated API and worker at the restored resources. Run audit and status, verify known graph evidence and confirm readiness. Before real recovery invalidate restored sessions and outstanding account links to prevent reviving revoked access. Obtain approval before any traffic cutover.

For a local rehearsal, put pg_dump and pg_restore on PATH and set MINDLY_RESTORE_DRILL=1 before the README browser test. It archives only the generated test schema, deliberately damages its generated PDF, verifies detection, restores the schema and PDF, and checks graph rows. The test does not exercise an external backup service.

## Release rehearsal

Use Node 24 and install the locked dependencies. Build the Vite client with npm run build from client. Leave VITE_API_BASE_URL unset for same-origin production. Install the worker environment using the README. Prepare and migrate an isolated database. Use a dedicated runtime role and protect the private volume from other users.

Set NODE_ENV=production for both services. Supply the database and authenticated SMTP settings in server/.env.example via runtime configuration. Set MAIL_FROM to the sender address alone, FRONTEND_ORIGIN to the HTTPS origin without a path, and DOCUMENT_STORAGE_DIR to an existing absolute path outside client/dist. Do not expose server configuration to the frontend. The worker needs database and storage access and does not require mail credentials.

With SERVE_CLIENT=true Express serves the built assets, root and both account link paths. Set BIND_HOST to the private listening IP. If using one reverse proxy, set TRUSTED_PROXY_IP to its exact source IP, block direct access to the API and have the proxy overwrite client-supplied forwarding headers with the verified client address and original protocol. Terminate TLS at the proxy, redirect HTTP there, preserve Origin and allow multipart overhead above 10 MB. The API listener itself speaks HTTP. Point all API instances at the same PostgreSQL database and schema. The local HTTPS rehearsal wraps the app directly and does not test an external proxy or certificate chain.

From server run `node scripts/preflight.js` with production settings. It loads the app without listening, checks for the client entry when bundled, probes tables and storage, and loads Python dependencies. It does not contact SMTP. On failure check the named stage and correct configuration before starting. Once authorized in a target environment, verify TLS, SMTP delivery and the registration and password reset links using a designated test account. See the durable mail procedure below.

Supervise npm start and npm run worker separately. Allow the API 30 seconds to drain and the worker time to finish a 120-second extraction plus persistence. Verify supervisor signal forwarding before rollout. Run the readiness and queue checks above. Keep the prior release and matching client assets available. On regression pause incoming traffic and job claims, check schema compatibility, and roll back API, worker and client together. Apply migrations 009 and 010 before starting the updated API. If data recovery is necessary, follow the isolated restore procedure before requesting cutover approval.

## Durable mail

Apply 009_email_outbox.sql once. Supply MAIL_TOKEN_KEY as 64 random hexadecimal characters (32 bytes) from a secret store on each API replica. Keep it separate from database backups. Drain pending links before rotating it. Changing it early prevents pending links from being reconstructed. Only hashes and references are persisted. No separate mail worker is needed.

Each API polls once a second and claims one item at a time with a three-minute lease. Verification and recovery jobs expire with their links. Change notifications expire after 24 hours. Successful and superseded jobs are removed. Explicit temporary SMTP rejections and connection failures retry after 1, 10, 60, 180 and 300 seconds. Permanent and ambiguous send errors stop retries. A crash after SMTP acceptance but before acknowledgement can duplicate mail. Review mailPending and mailFailed in operations status before rows expire. Expired rows are purged every minute. Keep mail disabled or isolated during restore rehearsals.

## Shared rate limits

Apply 010_shared_rate_limits.sql once. The eight existing request budgets use separate scopes and hashed identifiers. PostgreSQL starts a fixed window on the first request. Counter increments are atomic across replicas. A successful login refunds its account charge only within the original window. The IP charge remains. Rate-limited routes fail closed on database errors. Investigate database availability if those requests start returning 500 responses.

Each API prunes up to 2,000 expired rows every 30 seconds. Expiry works immediately even if cleanup lags. Monitor table growth, write latency and connection usage as replicas increase. Verify the proxy configuration above before scaling so clients are attributed correctly. Do not truncate active counters during a rolling restart.
