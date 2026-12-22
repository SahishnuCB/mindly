BEGIN;

CREATE TABLE workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    owner_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

    name VARCHAR(120) NOT NULL
        CHECK (
            name = btrim(name)
            AND char_length(name) >= 1
        ),

    description VARCHAR(1000) NOT NULL DEFAULT '',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX workspaces_owner_updated_idx
    ON workspaces (
        owner_id,
        updated_at DESC,
        id
    );

COMMIT;