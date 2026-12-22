BEGIN;

ALTER TABLE documents
    ADD CONSTRAINT documents_workspace_document_unique
    UNIQUE (workspace_id, id);


CREATE TABLE workspace_concepts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    workspace_id UUID NOT NULL
        REFERENCES workspaces(id) ON DELETE CASCADE,

    canonical_name VARCHAR(200) NOT NULL
        CHECK (
            canonical_name = lower(btrim(canonical_name))
            AND char_length(canonical_name) >= 3
        ),

    display_name VARCHAR(200) NOT NULL
        CHECK (
            char_length(btrim(display_name)) >= 1
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (workspace_id, id),

    UNIQUE (workspace_id, canonical_name)
);


CREATE TABLE document_concept_sources (
    workspace_id UUID NOT NULL,

    document_id UUID NOT NULL,

    concept_id UUID NOT NULL,

    extraction_concept_id VARCHAR(64) NOT NULL,

    frequency INTEGER NOT NULL
        CHECK (frequency >= 1),

    pages INTEGER[] NOT NULL
        CHECK (
            cardinality(pages) BETWEEN 1 AND 300
        ),

    evidence JSONB NOT NULL DEFAULT '[]'::jsonb
        CHECK (
            jsonb_typeof(evidence) = 'array'
            AND jsonb_array_length(evidence) <= 5
        ),

    PRIMARY KEY (document_id, concept_id),

    UNIQUE (document_id, extraction_concept_id),

    FOREIGN KEY (workspace_id, document_id)
        REFERENCES documents(workspace_id, id)
        ON DELETE CASCADE,

    FOREIGN KEY (workspace_id, concept_id)
        REFERENCES workspace_concepts(workspace_id, id)
        ON DELETE CASCADE
);


CREATE INDEX document_concept_sources_concept_idx
    ON document_concept_sources(workspace_id, concept_id);


CREATE TABLE workspace_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    workspace_id UUID NOT NULL
        REFERENCES workspaces(id) ON DELETE CASCADE,

    source_concept_id UUID NOT NULL,

    target_concept_id UUID NOT NULL,

    relationship_type VARCHAR(30) NOT NULL
        CHECK (
            relationship_type IN (
                'uses',
                'requires',
                'contains',
                'reduces',
                'produces',
                'manages',
                'regulates',
                'defines',
                'describes'
            )
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (source_concept_id <> target_concept_id),

    UNIQUE (workspace_id, id),

    UNIQUE (
        workspace_id,
        source_concept_id,
        relationship_type,
        target_concept_id
    ),

    FOREIGN KEY (workspace_id, source_concept_id)
        REFERENCES workspace_concepts(workspace_id, id)
        ON DELETE CASCADE,

    FOREIGN KEY (workspace_id, target_concept_id)
        REFERENCES workspace_concepts(workspace_id, id)
        ON DELETE CASCADE
);


CREATE INDEX workspace_relationships_target_idx
    ON workspace_relationships(
        workspace_id,
        target_concept_id
    );


CREATE TABLE document_relationship_sources (
    workspace_id UUID NOT NULL,

    document_id UUID NOT NULL,

    relationship_id UUID NOT NULL,

    extraction_relationship_id VARCHAR(64) NOT NULL,

    frequency INTEGER NOT NULL
        CHECK (frequency >= 1),

    evidence JSONB NOT NULL
        CHECK (
            jsonb_typeof(evidence) = 'array'
            AND jsonb_array_length(evidence)
                BETWEEN 1 AND 5
        ),

    PRIMARY KEY (document_id, relationship_id),

    UNIQUE (document_id, extraction_relationship_id),

    FOREIGN KEY (workspace_id, document_id)
        REFERENCES documents(workspace_id, id)
        ON DELETE CASCADE,

    FOREIGN KEY (workspace_id, relationship_id)
        REFERENCES workspace_relationships(workspace_id, id)
        ON DELETE CASCADE
);


CREATE INDEX document_relationship_sources_relationship_idx
    ON document_relationship_sources(
        workspace_id,
        relationship_id
    );

COMMIT;