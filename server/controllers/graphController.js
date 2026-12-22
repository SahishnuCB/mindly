const {
    getWorkspaceGraph,
    getGraphSources,
} = require("../services/workspaceGraphService");

const {
    graphEntityIdSchema,
    graphSourcesSchema,
} = require("../validators/graphValidator");

async function getGraph(req, res, next) {
    res.set("Cache-Control", "no-store");

    try {
        const graph = await getWorkspaceGraph(
            req.user.id,
            req.workspace.id,
        );

        if (!graph) {
            return res.status(404).json({
                status: "error",
                message: "Workspace not found.",
            });
        }

        return res.status(200).json({
            status: "success",
            graph,
        });

    } catch (error) {
        return next(error);
    }
}

async function sendSources(
    req,
    res,
    next,
    entityType,
    entityId,
) {
    res.set("Cache-Control", "no-store");

    const idValidation =
        graphEntityIdSchema.safeParse(entityId);

    const paginationValidation =
        graphSourcesSchema.safeParse(req.query);

    if (
        !idValidation.success ||
        !paginationValidation.success
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid graph source request.",
        });
    }

    try {
        const result = await getGraphSources(
            req.user.id,
            req.workspace.id,
            idValidation.data,
            entityType,
            paginationValidation.data,
        );

        if (!result) {
            return res.status(404).json({
                status: "error",
                message: "Graph entity not found.",
            });
        }

        return res.status(200).json({
            status: "success",
            ...result,
        });

    } catch (error) {
        return next(error);
    }
}


function getConceptSources(req, res, next) {
    return sendSources(
        req,
        res,
        next,
        "concept",
        req.params.conceptId,
    );
}


function getRelationshipSources(req, res, next) {
    return sendSources(
        req,
        res,
        next,
        "relationship",
        req.params.relationshipId,
    );
}

module.exports = {
    getGraph,
    getConceptSources,
    getRelationshipSources,
};