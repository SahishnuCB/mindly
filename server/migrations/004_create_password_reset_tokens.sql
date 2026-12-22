BEGIN;

CREATE TABLE password_reset_tokens (
    user_id UUID PRIMARY KEY
        REFERENCES users(id) ON DELETE CASCADE,

    token_hash BYTEA NOT NULL UNIQUE
        CHECK (octet_length(token_hash) = 32),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    expires_at TIMESTAMPTZ NOT NULL
        DEFAULT (NOW() + INTERVAL '30 minutes'),

    CHECK (expires_at > created_at)
);

CREATE INDEX password_reset_tokens_expiry_idx
    ON password_reset_tokens(expires_at);

COMMIT;