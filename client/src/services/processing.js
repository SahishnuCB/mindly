const messages = {
  PAGE_LIMIT_EXCEEDED:
    "This PDF exceeds the 300-page limit. Split it into chapters of 300 pages or fewer and upload each part. Retrying the same file won’t help.",
  TEXT_LIMIT_EXCEEDED:
    "The extracted text exceeds 50,000 characters on one page or 1,000,000 in total. Split the PDF or re-export dense pages with shorter text blocks.",
  SENTENCE_LIMIT_EXCEEDED:
    "The text exceeds 25,000 sentences or contains a sentence longer than 20,000 characters. Split the PDF or re-export it with sentence breaks.",
  PDF_PASSWORD_REQUIRED:
    "This PDF is locked. Upload an unlocked copy you’re authorized to use.",
  INVALID_PDF:
    "The PDF could not be opened. Check it in a PDF reader, then export and upload a fresh copy.",
  EMPTY_PDF:
    "This PDF has no pages. Export a copy containing the pages you want to study.",
  NO_EXTRACTABLE_TEXT:
    "No readable text was found. Upload a searchable PDF or a clearer scan of printed English text.",
  OCR_UNAVAILABLE:
    "English scan recognition is unavailable. Ask the administrator to check the worker’s OCR data, then retry.",
  OCR_FAILED:
    "Text recognition failed on a scanned page. Upload a clearer scan or a searchable PDF.",
  OCR_PAGE_TOO_LARGE:
    "A scanned page is too large to render safely. Resize or crop the scan and upload a new copy.",
  EXTRACTION_TIMEOUT:
    "Processing timed out after 120 seconds. Split the PDF into shorter sections, especially for scans.",
  EXTRACTOR_OUTPUT_LIMIT:
    "The extracted data exceeded the 16 MB result limit. Split the PDF into smaller sections and upload each part.",
  EXTRACTOR_DIAGNOSTIC_LIMIT:
    "The reader produced too many diagnostics. Re-export the PDF or ask the administrator to check the worker.",
  FILE_NOT_FOUND:
    "The worker could not find the stored PDF. Ask the administrator to check shared storage before retrying.",
  INVALID_STORAGE_KEY:
    "The stored file reference is invalid. Ask the administrator to check the document record.",
  INVALID_ARGUMENTS:
    "The worker received an invalid request. Ask the administrator to check the extraction setup.",
  EXTRACTOR_START_FAILED:
    "The PDF reader could not start. Ask the administrator to check the Python environment, then retry.",
  EXTRACTOR_UNAVAILABLE:
    "The extraction tools are unavailable. Ask the administrator to check the worker installation, then retry.",
  EXTRACTOR_CRASHED:
    "The PDF reader stopped unexpectedly. Retry once, then try a smaller section if it happens again.",
  EXTRACTOR_INVALID_OUTPUT:
    "The reader returned unusable data. Retry once. If it happens again, ask the administrator to check the worker version.",
  JOB_LEASE_EXPIRED:
    "The worker did not confirm completion in time. Check that it is running, then retry.",
  EXTRACTION_FAILED:
    "The worker could not extract this document. Check the PDF opens correctly, then retry or upload a freshly exported copy.",
};

export function processingFailure(code) {
  return Object.hasOwn(messages, code)
    ? messages[code]
    : "The upload was saved, but processing stopped without a known cause. Retry from the document menu. If it fails again, ask the administrator to check the job log.";
}

export function processingLabel(job) {
  switch (job.status) {
    case "queued":
      return job.errorCode ? "Retry queued" : "Queued for processing";
    case "processing":
      return "Processing…";
    case "completed":
      return "Processed";
    case "failed":
      return "Processing failed";
    default:
      return "Status unavailable";
  }
}
