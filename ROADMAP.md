# Mindly release roadmap

1. P0 Restore the upload path. Replace the obsolete synchronous client with cookie sessions, email verification and recovery, workspace management, validated drag and drop and job tracking. Test request contracts and build.
2. P0 Deliver graph exploration. Support searchable concepts, directional navigation, document evidence and pagination on narrow and wide screens. Preserve document extraction summaries. Test graph selection and rendering.
3. P1 Verify release. Exercise a real PDF through Python and Node, run PostgreSQL suites, document setup, verify browser flows and record deployment requirements.

Manual concept merging remains future scope.

Milestones 1–3 passed local release checks. Deployment gates remain in README.md.

## Production preparation
4. P0 Separate liveness and readiness, scope proxy trust, harden responses and drain API requests on shutdown.
5. P0 Add operator checks for stuck jobs and document integrity, expired record maintenance and an isolated backup restoration drill.
6. P1 Exercise real local SMTP and the production web policy, document release and rollback procedures. Keep external hosting, mail providers, retention policy and public rollout subject to owner approval.

Milestones 4–6 passed locally. Remaining gates require owner approval for an external target, mail and proxy choices, backup retention, monitoring integrations and rollout. No external services selected.

7. Persist verification, reset and notification delivery in PostgreSQL with leased retries.
8. Share authentication and upload rate limits across API instances through PostgreSQL.
9. Recognize English scans locally and label OCR quotations in workspace graphs.

Milestones 7 and 8 passed locally with isolated PostgreSQL schemas. Existing installations need migrations 009 and 010 and the shared mail secret. External deployment remains pending approval.

Milestone 9 passed locally. Install English OCR data once per worker environment as described in README.md.
