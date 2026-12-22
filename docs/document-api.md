# Mindly Document API

Base URL: `http://localhost:5000/api/workspaces`

## Authentication

All document endpoints require an authenticated session.

Frontend requests must include:

```javascript
credentials: "include"
```

State-changing requests must originate from the configured frontend origin.

## Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /:id/documents | Upload a PDF |
| GET | /:id/documents | List workspace documents |
| GET | /:id/documents/:documentId | Get document metadata and processing status |
| GET | /:id/documents/:documentId/extraction | Retrieve completed extraction |

## Uploading a PDF

Use multipart/form-data with the field name `pdf`.

```javascript
const form = new FormData();

form.append("pdf", file);

const response = await fetch(
    `${API_URL}/api/workspaces/${workspaceId}/documents`,
    {
        method: "POST",
        credentials: "include",
        body: form,
    }
);
```

Do not manually set the Content-Type header for FormData.

A successful upload returns HTTP 202.

## Processing states

- queued: Waiting for a background worker.
- processing: Extraction in progress.
- completed: Extraction results are available.
- failed: Extraction could not complete.

The frontend can poll document metadata to track processing.

## Extraction results

A completed extraction returns HTTP 200 with:

- documentId
- pipelineVersion
- extractedAt
- data.pageCount
- data.totalCharacterCount
- data.pages
- data.processedText
- data.concepts

Concepts currently contain a temporary ID, normalized name,
frequency and associated page numbers.

## Error responses

| Status | Meaning |
|---|---|
| 400 | Invalid request or PDF |
| 401 | Authentication required |
| 403 | Untrusted request origin for writes |
| 404 | Workspace or document unavailable |
| 409 | Duplicate, storage quota exceeded or extraction unavailable |
| 413 | PDF exceeds the upload size limit |
| 429 | Too many upload requests |

## Current limits

- Maximum PDF size: 10 MB.
- Maximum pages per extraction: 300.
- Maximum extracted characters: 1,000,000.
- Maximum extraction duration: 120 seconds.
- Maximum processing attempts: 3.

Scanned PDFs without extractable text and password-protected
PDFs are not currently supported.

## Local development

Apply database migrations 006 and 007.

Install the worker's Python dependencies in worker/.venv
using worker/requirements.txt.

Run the backend and worker in separate terminals:

```bash
cd server
npm run dev
```

```bash
cd server
npm run worker
```

Uploaded files are stored privately under server/storage/documents.

## Current limitations

Concept extraction uses an initial NLP pipeline.
Precise source highlights, semantic relationships, OCR,
flashcards and persistent editable concepts are planned
for later milestones.