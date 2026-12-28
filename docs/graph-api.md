# Mindly Workspace Graph API

All endpoints require an authenticated session and workspace ownership.

## Endpoints

| Method | Endpoint |
|---|---|
| GET | /api/workspaces/:id/graph |
| GET | /api/workspaces/:id/graph/concepts/:conceptId/sources |
| GET | /api/workspaces/:id/graph/relationships/:relationshipId/sources |

## Graph response

The graph endpoint returns:

```json
{
    "status": "success",
    "graph": {
        "workspaceId": "workspace-uuid",
        "nodes": [],
        "edges": []
    }
}
```

Nodes contain:

- id
- name
- canonicalName
- documentCount
- frequency

Edges contain:

- id
- sourceConceptId
- targetConceptId
- type
- documentCount
- frequency

Node and edge IDs are persistent UUIDs within the workspace.

Concepts are automatically grouped by exact normalized name.
Similar names are not automatically merged.

## Source responses

The source endpoints return:

- entityId
- entityType
- sources
- pagination

Each source includes:

- documentId
- originalName
- createdAt
- pipelineVersion
- frequency
- pages
- evidence

Evidence contains its page number, exact extracted quotation,
inclusive start offset and exclusive end offset.

Offsets use Unicode code points. For OCR evidence, the quote carries `ocr: true` and the offsets refer to recognized text. Older and native-text evidence can omit this flag.

Older pdf-nlp-v1 documents may have page references without
exact quotations.

## Pagination

Source endpoints support:

- limit: default 5, maximum 10.
- offset: default 0.

The pagination object includes limit, offset and hasMore.

## Errors

- 400: Invalid ID or pagination.
- 401: Authentication required.
- 404: Workspace or graph entity unavailable.

## Local setup

Apply migration 008_create_workspace_graph.sql.

Newly completed extractions are projected into the workspace
graph in the same database transaction as job completion.

Previously completed extractions can be imported using the
local backfillWorkspaceGraph.js script.

## Limitations

Graph relationships are extracted using conservative linguistic
rules and are not independently verified facts.

Exact-name merging can combine concepts with different meanings.
Manual corrections and semantic disambiguation are planned.
