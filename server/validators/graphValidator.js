const { z } = require("zod");

const graphEntityIdSchema = z.string().uuid();

const graphSourcesSchema = z.object({
    limit: z.coerce.number()
        .int()
        .min(1)
        .max(10)
        .default(5),

    offset: z.coerce.number()
        .int()
        .min(0)
        .max(10000)
        .default(0),
}).strict();

module.exports = {
    graphEntityIdSchema,
    graphSourcesSchema,
};