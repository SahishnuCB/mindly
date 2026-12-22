BEGIN;

CREATE TABLE document_extractions (
    document_id UUID PRIMARY KEY
        REFERENCES documents(id) ON DELETE CASCADE,

    pipeline_version VARCHAR(64) NOT NULL,

    result JSONB NOT NULL
        CHECK (jsonb_typeof(result) = 'object'),

    extracted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;