import { test } from "node:test";
import assert from "node:assert/strict";
import { pdfBody, list, request } from "./src/services/api.js";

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
