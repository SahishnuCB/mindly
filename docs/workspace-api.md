# Mindly Workspace API

Base URL: http://localhost:5000/api/workspaces

All requests require an authenticated session.

Use credentials: "include" in frontend fetch requests.

POST and PATCH requests require application/json and the
configured trusted frontend origin.

## POST /

Create a workspace.

Request:

```json
{
    "name": "Control Systems",
    "description": "Semester study materials."
}
```

Name: required, 1–120 characters.
Description: optional, maximum 1000 characters.

Success: 201 Created

```json
{
    "status": "success",
    "workspace": {
        "id": "<uuid>",
        "name": "Control Systems",
        "description": "Semester study materials.",
        "createdAt": "<timestamp>",
        "updatedAt": "<timestamp>"
    }
}
```

## GET /

List the authenticated user's workspaces.

Optional query parameters:

- limit: 1–100, default 20
- offset: 0–10000, default 0

Results are ordered by most recently updated first.

Success: 200 OK

```json
{
    "status": "success",
    "workspaces": [],
    "pagination": {
        "limit": 20,
        "offset": 0,
        "hasMore": false
    }
}
```

## GET /:id

Retrieve a workspace by UUID.

Success: 200 OK

Returns status and workspace.

## PATCH /:id

Update the workspace name, description, or both.

Request:

```json
{
    "name": "Control Systems - Semester 4"
}
```

At least one field must be supplied.

Omitted fields remain unchanged.

Success: 200 OK

Returns status and the updated workspace.

## Error responses

| Status | Meaning |
|---|---|
| 400 | Invalid input or workspace ID |
| 401 | Authentication required |
| 403 | Untrusted request origin |
| 404 | Workspace does not exist or is inaccessible |
| 415 | Unsupported content type |

Workspace ownership is determined by the authenticated
session. Do not send owner_id or user_id in request bodies.

## Pending functionality

- Document uploads associated with workspaces
- Persistent processing jobs
- Workspace deletion and file cleanup
- Concepts and relationships
- Flashcards and study progress