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
