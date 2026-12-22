BEGIN;

CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    workspace_id UUID NOT NULL
        REFERENCES workspaces(id) ON DELETE RESTRICT,

    original_name VARCHAR(255) NOT NULL
        CHECK (char_length(btrim(original_name)) >= 1),

    storage_key UUID NOT NULL UNIQUE,

    size_bytes INTEGER NOT NULL
        CHECK (
            size_bytes > 0
            AND size_bytes <= 10485760
        ),

    content_sha256 BYTEA NOT NULL
        CHECK (octet_length(content_sha256) = 32),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (workspace_id, content_sha256)
);

CREATE INDEX documents_workspace_created_idx
    ON documents (
        workspace_id,
        created_at DESC,
        id
    );


CREATE TABLE document_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    document_id UUID NOT NULL UNIQUE
        REFERENCES documents(id) ON DELETE CASCADE,

    status VARCHAR(20) NOT NULL DEFAULT 'queued'
        CHECK (
            status IN (
                'queued',
                'processing',
                'completed',
                'failed'
            )
        ),

    attempt_count INTEGER NOT NULL DEFAULT 0
        CHECK (attempt_count BETWEEN 0 AND 3),

    available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    started_at TIMESTAMPTZ,

    finished_at TIMESTAMPTZ,

    lease_token UUID,

    lease_expires_at TIMESTAMPTZ,

    error_code VARCHAR(64),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        (
            status = 'queued'
            AND lease_token IS NULL
            AND lease_expires_at IS NULL
            AND finished_at IS NULL
        )
        OR
        (
            status = 'processing'
            AND lease_token IS NOT NULL
            AND lease_expires_at IS NOT NULL
            AND started_at IS NOT NULL
            AND finished_at IS NULL
        )
        OR
        (
            status IN ('completed', 'failed')
            AND lease_token IS NULL
            AND lease_expires_at IS NULL
            AND finished_at IS NOT NULL
        )
    )
);


CREATE INDEX document_jobs_queue_idx
    ON document_jobs (
        available_at,
        created_at,
        id
    )
    WHERE status = 'queued';


CREATE INDEX document_jobs_expired_lease_idx
    ON document_jobs (lease_expires_at)
    WHERE status = 'processing';

COMMIT;