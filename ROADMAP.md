# Mindly release roadmap

## Product milestones after the technical review

1. **Authentication UX — verified and approved.** Dedicated check-email page, shared rate limits for verification resend, actionable expired-link and pending-account feedback, automatic session after link and password verification. Tests cover link reuse, throttling, privacy, session rotation, rollback, mobile layout and the full browser journey. Owner approved the authentication flow and visuals.
2. **Workspace and document management — locally verified.** Responsive application shell with sidebar, account menu and contextual search. Grid/list library with workspace creation, rename and deletion. Separate Documents and Knowledge Graph pages. Multi-PDF picker and drag-and-drop with compact upload results, visible failures and separate processing guidance. Rename, delete, retry and reprocess documents. Tests cover navigation, duplicate detection, mixed-success batches, page limits, ownership and preservation of shared evidence. Stop here until the owner explicitly authorizes milestone 3.
3. **Knowledge extraction engine — planned.** Benchmark representative academic PDFs against the current pipeline for accuracy and performance. Improve technical term recognition, ranking, normalization, acronyms and equivalent names. Expand evidence-backed relationships and cross-document connections. Measure irrelevant concepts and unsupported assertions alongside recall and runtime.
4. **Interactive knowledge graph — planned.** Full workspace view with draggable nodes, zoom, pan, fullscreen, concept and document filters, relationship exploration and navigation, concept correction and merging. Test keyboard and touch controls, large graphs and evidence preservation.
5. **Source viewer and search — planned.** Authenticated PDF viewer with direct page navigation, search across uploaded documents and accessible evidence for both concepts and relationships. Test page accuracy, OCR excerpts and isolation between owners.
6. **Study features — planned.** Evidence-derived flashcards, concept summaries, revision tools and graph export. Test source fidelity, saved progress and export completeness.

For every milestone preserve existing functionality, user data, strict workspace ownership and the approved visual identity in AGENTS.md. Use the shared theme and components based on the post-intro landing page and authentication screens. Retain the original colors, fonts, robot, constellation and motion. Prefer free local open-source tools. No paid APIs, subscriptions, infrastructure or public deployment. Require explicit approval before transmitting any user document externally. Test each milestone thoroughly and keep this file and PROGRESS.md current.

## Historical release milestones

1. P0 Restore the upload path. Replace the obsolete synchronous client with cookie sessions, email verification and recovery, workspace management, validated drag and drop and job tracking. Test request contracts and build.
2. P0 Deliver graph exploration. Support searchable concepts, directional navigation, document evidence and pagination on narrow and wide screens. Preserve document extraction summaries. Test graph selection and rendering.
3. P1 Verify release. Exercise a real PDF through Python and Node, run PostgreSQL suites, document setup, verify browser flows and record deployment requirements.

Manual concept merging is scheduled in product milestone 4.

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
