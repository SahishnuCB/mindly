const { z } = require("zod");

const workspaceName = z.string()
    .trim()
    .min(1)
    .max(120);

const workspaceDescription = z.string()
    .trim()
    .max(1000);


const createWorkspaceSchema = z.object({
    name: workspaceName,
    description: workspaceDescription.default(""),
}).strict();


const updateWorkspaceSchema = z.object({
    name: workspaceName.optional(),
    description: workspaceDescription.optional(),
}).strict().refine(
    (data) =>
        data.name !== undefined ||
        data.description !== undefined,
    {
        message: "At least one field must be provided.",
    },
);


const workspaceIdSchema = z.string().uuid();


const listWorkspacesSchema = z.object({
    limit: z.coerce.number()
        .int()
        .min(1)
        .max(100)
        .default(20),

    offset: z.coerce.number()
        .int()
        .min(0)
        .max(10000)
        .default(0),
}).strict();


module.exports = {
    createWorkspaceSchema,
    updateWorkspaceSchema,
    workspaceIdSchema,
    listWorkspacesSchema,
};