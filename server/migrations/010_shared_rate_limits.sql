BEGIN;

CREATE TABLE rate_limit_windows (
    scope text NOT NULL,
    key_hash bytea NOT NULL CHECK (octet_length(key_hash) = 32),
    hits integer NOT NULL CHECK (hits >= 0),
    resets_at timestamptz(3) NOT NULL,
    PRIMARY KEY (scope, key_hash)
);

CREATE INDEX rate_limit_expiry ON rate_limit_windows(resets_at);
COMMIT;
