const { z } = require("zod");
const { workspaceIdSchema } = require("../validators/workspaceValidator");
const { renameDocument, queueDocument, remove } = require("../services/libraryService");

const renameSchema = z.object({
    name: z.string().trim().min(1).max(255)
        .regex(/^[^/\\\x00-\x1f\x7f]+$/)
        .refine(value => !/^\.pdf$/i.test(value))
        .transform(value => /\.pdf$/i.test(value) ? value : value + ".pdf")
        .pipe(z.string().max(255)),
}).strict();

function respond(res, result, status = 200) {
    if (!result) return res.status(404).json({ status: "error", message: "Item not found." });
    if (result.conflict) return res.status(409).json({
        status: "error",
        message: "Processing is active or the job changed. Refresh and try again when it finishes.",
    });
    return res.status(status).json({
        status: "success",
        warning: result.incomplete ? "Removed from your library. File cleanup needs administrator attention." : undefined,
    });
}

function documentAction(action) {
    return async (req, res) => {
        const id = workspaceIdSchema.safeParse(req.params.documentId);
        if (!id.success) return res.status(400).json({ status: "error", message: "Invalid document ID." });
        return action(req, res, req.user.id, req.workspace.id, id.data);
    };
}

exports.rename = documentAction(async (req, res, owner, workspace, id) => {
    const parsed = renameSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({
        status: "error", message: "Enter a PDF name without path separators, up to 255 characters including .pdf.",
    });
    return respond(res, await renameDocument(owner, workspace, id, parsed.data.name));
});

const enqueue = expected => documentAction(async (req, res, owner, workspace, id) =>
    respond(res, await queueDocument(owner, workspace, id, expected), 202));

exports.retry = enqueue("failed");
exports.reprocess = enqueue("completed");
exports.deleteDocument = documentAction(async (req, res, owner, workspace, id) =>
    respond(res, await remove(owner, workspace, id)));
exports.deleteWorkspace = async (req, res) =>
    respond(res, await remove(req.user.id, req.workspace.id));
