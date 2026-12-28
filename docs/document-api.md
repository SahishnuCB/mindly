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

## Source evidence (pdf-nlp-v2)

Concepts extracted using pdf-nlp-v2 include up to five
supporting source passages.

Example:

```json
{
    "name": "negative feedback",
    "frequency": 1,
    "pages": [2],
    "evidence": [
        {
            "pageNumber": 2,
            "startOffset": 64,
            "endOffset": 125,
            "quote": "Negative feedback reduces the error between input and output."
        }
    ]
}
```

Offsets refer to Unicode code points within the extracted
page text. The start offset is inclusive and the end
offset is exclusive.

JavaScript clients should use Array.from(page.text) when
interpreting these offsets.

The backend verifies each quotation against its source text
before storing the extraction.

Older pdf-nlp-v1 results do not contain evidence.
Visual PDF-coordinate highlighting is not yet implemented.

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

Password-protected PDFs must be unlocked before upload.

## English scan recognition (pdf-nlp-v4)

Image pages with no selectable text or only a page label such as Page 2 of 4 use local Tesseract OCR. Other pages keep their existing text, including pages with an existing OCR layer. A selectable header or watermark can prevent recognition of a scan on the same page. Handwriting, skew and low contrast can reduce accuracy.

Extraction pages include an ocr boolean. For recognized pages the text, character counts, sentence spans and evidence offsets refer to the recognized transcription. Offsets count Unicode code points. The uploaded PDF is unchanged. Check evidence against the original image.

Rendering is capped at 220 DPI, 4096 pixels per side and six million pixels per page. The normal text limits and overall job timeout still apply. OCR_UNAVAILABLE indicates missing English data. OCR_FAILED indicates recognition failed. OCR_PAGE_TOO_LARGE indicates an unsupported page size. NO_EXTRACTABLE_TEXT indicates no readable text across the document.

## Local development

Apply all migrations in numeric order as described in the README.

Install the worker's Python dependencies in worker/.venv
using worker/requirements.txt. Then run worker/install_ocr.py with the same interpreter.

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

## Relationships (pdf-nlp-v3)

Extraction results now include data.relationships.

Example:

```json
{
    "id": "relationship-1",
    "sourceConceptId": "concept-1",
    "targetConceptId": "concept-2",
    "type": "uses",
    "frequency": 2,
    "evidence": [
        {
            "pageNumber": 1,
            "startOffset": 0,
            "endOffset": 31,
            "quote": "A database engine uses indexes."
        }
    ]
}
```

Relationships reference concept IDs within the same
document extraction.

Supported relationship types:

- uses
- requires
- contains
- reduces
- produces
- manages
- regulates
- defines
- describes

Each document can contain up to 30 extracted relationships.

Repeated relationships are consolidated, retaining their
frequency and up to five supporting source passages.

Earlier pipeline versions do not include relationships.

Relationships are rule-based extraction results, not
independently verified facts.

## Current limitations

Concept extraction uses an initial NLP pipeline.
Precise source highlights, semantic relationships,
flashcards and persistent editable concepts are planned
for later milestones.
