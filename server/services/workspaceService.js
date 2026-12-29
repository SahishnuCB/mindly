const pool = require("../config/database");

const WORKSPACE_FIELDS = `
    id,
    name,
    description,
    created_at AS "createdAt",
    updated_at AS "updatedAt"
`;


async function createWorkspace(ownerId, data) {
    const result = await pool.query(
        `
        INSERT INTO workspaces (
            owner_id,
            name,
            description
        )
        VALUES ($1, $2, $3)
        RETURNING ${WORKSPACE_FIELDS}
        `,
        [
            ownerId,
            data.name,
            data.description,
        ],
    );

    return result.rows[0];
}


async function listWorkspaces(ownerId, options) {
    const { limit, offset } = options;

    const result = await pool.query(
        `
        SELECT ${WORKSPACE_FIELDS},
            (SELECT count(*)::int FROM documents d WHERE d.workspace_id=workspaces.id) AS "documentCount"
        FROM workspaces
        WHERE owner_id = $1
        ORDER BY updated_at DESC, id ASC
        LIMIT $2
        OFFSET $3
        `,
        [
            ownerId,
            limit + 1,
            offset,
        ],
    );

    return {
        workspaces: result.rows.slice(0, limit),

        pagination: {
            limit,
            offset,
            hasMore: result.rows.length > limit,
        },
    };
}


async function getWorkspace(ownerId, workspaceId) {
    const result = await pool.query(
        `
        SELECT ${WORKSPACE_FIELDS}
        FROM workspaces
        WHERE id = $1
            AND owner_id = $2
        `,
        [
            workspaceId,
            ownerId,
        ],
    );

    return result.rows[0] ?? null;
}


async function updateWorkspace(
    ownerId,
    workspaceId,
    changes,
) {
    const result = await pool.query(
        `
        UPDATE workspaces
        SET
            name = COALESCE($3, name),
            description = COALESCE($4, description),
            updated_at = clock_timestamp()
        WHERE id = $1
            AND owner_id = $2
        RETURNING ${WORKSPACE_FIELDS}
        `,
        [
            workspaceId,
            ownerId,
            changes.name ?? null,
            changes.description ?? null,
        ],
    );

    return result.rows[0] ?? null;
}


module.exports = {
    createWorkspace,
    listWorkspaces,
    getWorkspace,
    updateWorkspace,
};
