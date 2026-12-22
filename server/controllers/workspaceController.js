const workspaceService =
    require("../services/workspaceService");

const {
    createWorkspaceSchema,
    updateWorkspaceSchema,
    workspaceIdSchema,
    listWorkspacesSchema,
} = require("../validators/workspaceValidator");


async function createWorkspace(req, res, next) {
    const validation =
        createWorkspaceSchema.safeParse(req.body);

    if (!validation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid workspace details.",
        });
    }

    try {
        const workspace =
            await workspaceService.createWorkspace(
                req.user.id,
                validation.data,
            );

        return res.status(201).json({
            status: "success",
            workspace,
        });

    } catch (error) {
        return next(error);
    }
}


async function listWorkspaces(req, res, next) {
    const validation =
        listWorkspacesSchema.safeParse(req.query);

    if (!validation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid pagination parameters.",
        });
    }

    try {
        const result =
            await workspaceService.listWorkspaces(
                req.user.id,
                validation.data,
            );

        return res.status(200).json({
            status: "success",
            ...result,
        });

    } catch (error) {
        return next(error);
    }
}


async function getWorkspace(req, res, next) {
    const validation =
        workspaceIdSchema.safeParse(req.params.id);

    if (!validation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid workspace ID.",
        });
    }

    try {
        const workspace =
            await workspaceService.getWorkspace(
                req.user.id,
                validation.data,
            );

        if (!workspace) {
            return res.status(404).json({
                status: "error",
                message: "Workspace not found.",
            });
        }

        return res.status(200).json({
            status: "success",
            workspace,
        });

    } catch (error) {
        return next(error);
    }
}


async function updateWorkspace(req, res, next) {
    const idValidation =
        workspaceIdSchema.safeParse(req.params.id);

    if (!idValidation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid workspace ID.",
        });
    }

    const bodyValidation =
        updateWorkspaceSchema.safeParse(req.body);

    if (!bodyValidation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid workspace details.",
        });
    }

    try {
        const workspace =
            await workspaceService.updateWorkspace(
                req.user.id,
                idValidation.data,
                bodyValidation.data,
            );

        if (!workspace) {
            return res.status(404).json({
                status: "error",
                message: "Workspace not found.",
            });
        }

        return res.status(200).json({
            status: "success",
            workspace,
        });

    } catch (error) {
        return next(error);
    }
}


module.exports = {
    createWorkspace,
    listWorkspaces,
    getWorkspace,
    updateWorkspace,
};