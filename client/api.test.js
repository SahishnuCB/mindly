import { test } from "node:test";
import assert from "node:assert/strict";
import { pdfBody, list, request } from "./src/services/api.js";
import {
  processingLabel,
  processingFailure,
} from "./src/services/processing.js";

test("job labels distinguish uploaded documents from finished extractions", () => {
  assert.equal(processingLabel({ status: "queued" }), "Queued for processing");
  assert.equal(
    processingLabel({ status: "queued", errorCode: "EXTRACTOR_CRASHED" }),
    "Retry queued",
  );
  assert.equal(processingLabel({ status: "processing" }), "Processing…");
  assert.equal(processingLabel({ status: "failed" }), "Processing failed");
  assert.equal(processingLabel({ status: "completed" }), "Processed");
});

test("processing guidance explains limits and handles unfamiliar codes safely", () => {
  assert.match(
    processingFailure("PAGE_LIMIT_EXCEEDED"),
    /300-page limit.*Split/,
  );
  assert.match(processingFailure("TEXT_LIMIT_EXCEEDED"), /50,000.*1,000,000/);
  assert.match(processingFailure("SENTENCE_LIMIT_EXCEEDED"), /25,000.*20,000/);
  assert.match(processingFailure("EXTRACTION_TIMEOUT"), /120 seconds/);
  assert.match(processingFailure("JOB_LEASE_EXPIRED"), /worker.*retry/);
  assert.match(processingFailure("OCR_UNAVAILABLE"), /OCR data/);
  for (const code of [null, "toString", "unrecognized"]) {
    assert.match(processingFailure(code), /without a known cause/);
  }
});

test("PDF multipart field and limits", () => {
  const file = new File(["pdf"], "paper.PDF", { type: "application/pdf" });
  assert.equal(pdfBody(file).get("pdf"), file);
  for (const size of [0, 10485760])
    assert.throws(() => pdfBody({ name: file.name, type: file.type, size }));
  assert.throws(() => pdfBody(new File(["x"], "x.txt", { type: file.type })));
});
test("credentials, pagination and errors", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.credentials, "include");
    if (options.method === "POST")
      return Response.json({ message: "Duplicate" }, { status: 409 });
    const offset = new URL(url, "https://local").searchParams.get("offset");
    return Response.json({
      documents: [offset],
      pagination: { hasMore: offset === "0" },
    });
  });
  assert.deepEqual(await list("/documents", "documents"), ["0", "100"]);
  await assert.rejects(request("/documents", {}), /Duplicate/);
});
