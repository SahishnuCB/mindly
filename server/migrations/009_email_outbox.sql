BEGIN;

CREATE TABLE email_outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind text NOT NULL CHECK (kind IN ('verify','reset','changed')),
    registration_hash bytea REFERENCES pending_registrations(token_hash) ON DELETE CASCADE,
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    reset_hash bytea,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 6),
    available_at timestamptz NOT NULL DEFAULT now(),
    lease uuid,
    expires_at timestamptz NOT NULL,
    failed boolean NOT NULL DEFAULT false,
    CHECK ((kind = 'verify') = (registration_hash IS NOT NULL)),
    CHECK ((kind = 'verify') = (user_id IS NULL)),
    CHECK ((kind = 'reset') = (reset_hash IS NOT NULL))
);

CREATE INDEX email_outbox_due ON email_outbox(available_at,id) WHERE NOT failed;
CREATE INDEX email_outbox_expiry ON email_outbox(expires_at);
CREATE INDEX email_outbox_user ON email_outbox(user_id);
CREATE INDEX email_outbox_registration ON email_outbox(registration_hash);
COMMIT;
