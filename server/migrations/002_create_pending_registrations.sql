CREATE TABLE pending_registrations (
    token_hash BYTEA PRIMARY KEY
        CHECK (octet_length(token_hash) = 32),

    name VARCHAR(120) NOT NULL,

    email VARCHAR(254) NOT NULL
        CHECK (email = lower(btrim(email))),

    password_hash TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    expires_at TIMESTAMPTZ NOT NULL
        DEFAULT (NOW() + INTERVAL '30 minutes'),

    CHECK (expires_at > created_at)
);

CREATE INDEX pending_registrations_email_idx
    ON pending_registrations (email);

CREATE INDEX pending_registrations_expiry_idx
    ON pending_registrations (expires_at);