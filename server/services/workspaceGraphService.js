const pool = require("../config/database");

async function persistDocumentGraph(
    client,
    workspaceId,
    documentId,
    extraction,
) {
    const concepts = extraction.concepts;
    const relationships = extraction.relationships ?? [];

    if (
        !Array.isArray(concepts) ||
        concepts.length > 20 ||
        !Array.isArray(relationships) ||
        relationships.length > 30
    ) {
        throw new Error("Invalid graph extraction.");
    }

    // Serialize graph updates within the same workspace.

    const workspace = await client.query(
        `
        SELECT w.id
        FROM workspaces w
        JOIN documents d
            ON d.workspace_id = w.id
        WHERE w.id = $1
        AND d.id = $2
        FOR UPDATE OF w
        `,
        [workspaceId, documentId],
    );

    if (workspace.rowCount !== 1) {
        throw new Error("Graph workspace unavailable.");
    }

    // Replace this document's previous contributions.
    // Preserve permanent workspace concept and edge IDs.

    await client.query(
        `
        DELETE FROM document_relationship_sources
        WHERE workspace_id = $1
        AND document_id = $2
        `,
        [workspaceId, documentId],
    );

    await client.query(
        `
        DELETE FROM document_concept_sources
        WHERE workspace_id = $1
        AND document_id = $2
        `,
        [workspaceId, documentId],
    );

    // Persist page provenance with each quote so source queries stay small.
    const scanned = new Set((extraction.pages ?? [])
        .filter(page => page.ocr).map(page => page.pageNumber));
    function markEvidence(evidence) {
        return evidence?.map(item => scanned.has(item.pageNumber)
            ? { ...item, ocr: true } : item);
    }
    const conceptsJson = JSON.stringify(concepts.map(concept => ({
        ...concept, evidence: markEvidence(concept.evidence),
    })));

    // Create only previously unseen canonical concepts.

    await client.query(
        `
        INSERT INTO workspace_concepts (
            workspace_id,
            canonical_name,
            display_name
        )
        SELECT
            $1,
            c.name,
            c.name
        FROM jsonb_to_recordset($2::jsonb)
            AS c(name TEXT)
        ON CONFLICT (
            workspace_id,
            canonical_name
        ) DO NOTHING
        `,
        [
            workspaceId,
            conceptsJson,
        ],
    );

    // Link each document-local concept to its permanent ID.

    const conceptSources = await client.query(
        `
        INSERT INTO document_concept_sources (
            workspace_id,
            document_id,
            concept_id,
            extraction_concept_id,
            frequency,
            pages,
            evidence
        )
        SELECT
            $1,
            $2,
            wc.id,
            c.id,
            c.frequency,
            c.pages,
            COALESCE(c.evidence, '[]'::jsonb)
        FROM jsonb_to_recordset($3::jsonb) AS c(
            id TEXT,
            name TEXT,
            frequency INTEGER,
            pages INTEGER[],
            evidence JSONB
        )
        JOIN workspace_concepts wc
            ON wc.workspace_id = $1
            AND wc.canonical_name = c.name
        RETURNING
            concept_id,
            extraction_concept_id
        `,
        [
            workspaceId,
            documentId,
            conceptsJson,
        ],
    );

    if (conceptSources.rowCount !== concepts.length) {
        throw new Error("Concept projection incomplete.");
    }

    const conceptIds = new Map(
        conceptSources.rows.map(row => [
            row.extraction_concept_id,
            row.concept_id,
        ])
    );

    // Translate relationship endpoints to permanent IDs.

    const mappedRelationships = relationships.map(
        relationship => {
            const sourceId = conceptIds.get(
                relationship.sourceConceptId
            );

            const targetId = conceptIds.get(
                relationship.targetConceptId
            );

            if (!sourceId || !targetId || sourceId === targetId) {
                throw new Error("Invalid relationship endpoints.");
            }

            return {
                id: relationship.id,
                source_id: sourceId,
                target_id: targetId,
                type: relationship.type,
                frequency: relationship.frequency,
                evidence: markEvidence(relationship.evidence),
            };
        }
    );

    const relationshipsJson =
        JSON.stringify(mappedRelationships);

    // Create only previously unseen directional edges.

    await client.query(
        `
        INSERT INTO workspace_relationships (
            workspace_id,
            source_concept_id,
            target_concept_id,
            relationship_type
        )
        SELECT
            $1,
            r.source_id,
            r.target_id,
            r.type
        FROM jsonb_to_recordset($2::jsonb) AS r(
            source_id UUID,
            target_id UUID,
            type TEXT
        )
        ON CONFLICT (
            workspace_id,
            source_concept_id,
            relationship_type,
            target_concept_id
        ) DO NOTHING
        `,
        [
            workspaceId,
            relationshipsJson,
        ],
    );

    // Preserve document-specific relationship evidence.

    const relationshipSources = await client.query(
        `
        INSERT INTO document_relationship_sources (
            workspace_id,
            document_id,
            relationship_id,
            extraction_relationship_id,
            frequency,
            evidence
        )
        SELECT
            $1,
            $2,
            wr.id,
            r.id,
            r.frequency,
            r.evidence
        FROM jsonb_to_recordset($3::jsonb) AS r(
            id TEXT,
            source_id UUID,
            target_id UUID,
            type TEXT,
            frequency INTEGER,
            evidence JSONB
        )
        JOIN workspace_relationships wr
            ON wr.workspace_id = $1
            AND wr.source_concept_id = r.source_id
            AND wr.target_concept_id = r.target_id
            AND wr.relationship_type = r.type
        `,
        [
            workspaceId,
            documentId,
            relationshipsJson,
        ],
    );

    if (
        relationshipSources.rowCount !==
        relationships.length
    ) {
        throw new Error("Relationship projection incomplete.");
    }

    await pruneGraph(client, workspaceId);
    return {
        concepts: conceptSources.rowCount,
        relationships: relationshipSources.rowCount,
    };
}

// Called under the workspace lock after deletion or successful replacement.
async function pruneGraph(db, workspaceId) {
    await db.query(`
        DELETE FROM workspace_relationships r WHERE r.workspace_id=$1 AND NOT EXISTS (
            SELECT 1 FROM document_relationship_sources s
            WHERE s.workspace_id=$1 AND s.relationship_id=r.id
        )
    `, [workspaceId]);
    await db.query(`
        DELETE FROM workspace_concepts c WHERE c.workspace_id=$1 AND NOT EXISTS (
            SELECT 1 FROM document_concept_sources s
            WHERE s.workspace_id=$1 AND s.concept_id=c.id
        )
    `, [workspaceId]);
}

async function getWorkspaceGraph(ownerId, workspaceId) {
    const result = await pool.query(
        `
        WITH authorized_workspace AS (
            SELECT id
            FROM workspaces
            WHERE id = $1
            AND owner_id = $2
        ),

        nodes AS (
            SELECT
                c.id,
                c.display_name AS name,
                c.canonical_name AS "canonicalName",
                COUNT(s.document_id)::integer
                    AS "documentCount",
                SUM(s.frequency)::bigint
                    AS frequency
            FROM workspace_concepts c

            JOIN authorized_workspace w
                ON w.id = c.workspace_id

            JOIN document_concept_sources s
                ON s.workspace_id = c.workspace_id
                AND s.concept_id = c.id

            GROUP BY c.id
        ),

        edges AS (
            SELECT
                r.id,
                r.source_concept_id AS "sourceConceptId",
                r.target_concept_id AS "targetConceptId",
                r.relationship_type AS type,
                COUNT(s.document_id)::integer
                    AS "documentCount",
                SUM(s.frequency)::bigint
                    AS frequency
            FROM workspace_relationships r

            JOIN authorized_workspace w
                ON w.id = r.workspace_id

            JOIN document_relationship_sources s
                ON s.workspace_id = r.workspace_id
                AND s.relationship_id = r.id

            JOIN nodes source
                ON source.id = r.source_concept_id

            JOIN nodes target
                ON target.id = r.target_concept_id

            GROUP BY r.id
        )

        SELECT
            w.id AS "workspaceId",

            COALESCE(
                (
                    SELECT jsonb_agg(
                        to_jsonb(n)
                        ORDER BY n.name, n.id
                    )
                    FROM nodes n
                ),
                '[]'::jsonb
            ) AS nodes,

            COALESCE(
                (
                    SELECT jsonb_agg(
                        to_jsonb(e)
                        ORDER BY e.id
                    )
                    FROM edges e
                ),
                '[]'::jsonb
            ) AS edges

        FROM authorized_workspace w
        `,
        [
            workspaceId,
            ownerId,
        ],
    );

    return result.rows[0] ?? null;
}

async function getGraphSources(
    ownerId,
    workspaceId,
    entityId,
    entityType,
    options,
) {
    const { limit, offset } = options;

    let config;

    // Only predefined internal SQL identifiers are allowed.

    switch (entityType) {
        case "concept":
            config = {
                entityTable: "workspace_concepts",
                sourceTable: "document_concept_sources",
                foreignKey: "concept_id",
                pagesExpression: "s.pages",
            };
            break;

        case "relationship":
            config = {
                entityTable: "workspace_relationships",
                sourceTable: "document_relationship_sources",
                foreignKey: "relationship_id",
                pagesExpression: "NULL::integer[]",
            };
            break;

        default:
            throw new Error("Unsupported graph entity type.");
    }

    const result = await pool.query(
        `
        WITH authorized_entity AS (
            SELECT entity.id

            FROM ${config.entityTable} entity

            JOIN workspaces w
                ON w.id = entity.workspace_id

            WHERE w.id = $1
            AND w.owner_id = $2
            AND entity.id = $3

            AND EXISTS (
                SELECT 1
                FROM ${config.sourceTable} s
                WHERE s.workspace_id = w.id
                AND s.${config.foreignKey} = entity.id
            )
        ),

        source_page AS (
            SELECT
                d.id AS "documentId",
                d.original_name AS "originalName",
                d.created_at AS "createdAt",
                e.pipeline_version AS "pipelineVersion",
                s.frequency,
                ${config.pagesExpression} AS pages,
                s.evidence

            FROM authorized_entity entity

            JOIN ${config.sourceTable} s
                ON s.${config.foreignKey} = entity.id
                AND s.workspace_id = $1

            JOIN documents d
                ON d.id = s.document_id
                AND d.workspace_id = s.workspace_id

            JOIN document_extractions e
                ON e.document_id = d.id

            ORDER BY d.created_at DESC, d.id

            LIMIT $4
            OFFSET $5
        )

        SELECT
            entity.id AS "entityId",

            COALESCE(
                (
                    SELECT jsonb_agg(
                        to_jsonb(s)
                        ORDER BY s."createdAt" DESC,
                            s."documentId"
                    )
                    FROM source_page s
                ),
                '[]'::jsonb
            ) AS sources

        FROM authorized_entity entity
        `,
        [
            workspaceId,
            ownerId,
            entityId,
            limit + 1,
            offset,
        ],
    );

    const row = result.rows[0];

    if (!row) {
        return null;
    }

    return {
        entityId: row.entityId,
        entityType,

        sources: row.sources
            .slice(0, limit)
            .map(source => ({
                ...source,

                pages: source.pages ??
                    [...new Set(
                        source.evidence.map(
                            item => item.pageNumber
                        )
                    )].sort((a, b) => a - b),
            })),

        pagination: {
            limit,
            offset,
            hasMore: row.sources.length > limit,
        },
    };
}

module.exports = {
    pruneGraph,
    persistDocumentGraph,
    getWorkspaceGraph,
    getGraphSources,
};
