const {
    workspaceIdSchema,
} = require("../validators/workspaceValidator");

const {
    getWorkspace,
} = require("../services/workspaceService");


async function requireWorkspace(req, res, next) {
    const validation =
        workspaceIdSchema.safeParse(req.params.id);

    if (!validation.success) {
        return res.status(400).json({
            status: "error",
            message: "Invalid workspace ID.",
        });
    }

    try {
        const workspace = await getWorkspace(
            req.user.id,
            validation.data,
        );

        if (!workspace) {
            return res.status(404).json({
                status: "error",
                message: "Workspace not found.",
            });
        }

        req.workspace = workspace;

        return next();

    } catch (error) {
        return next(error);
    }
}


module.exports = requireWorkspace;