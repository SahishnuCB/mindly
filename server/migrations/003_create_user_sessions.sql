CREATE TABLE user_sessions (
    token_hash BYTEA PRIMARY KEY
        CHECK (octet_length(token_hash) = 32),

    user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    expires_at TIMESTAMPTZ NOT NULL
        DEFAULT (NOW() + INTERVAL '24 hours'),

    CHECK (expires_at > created_at)
);

CREATE INDEX user_sessions_user_id_idx
    ON user_sessions(user_id);

CREATE INDEX user_sessions_expiry_idx
    ON user_sessions(expires_at);