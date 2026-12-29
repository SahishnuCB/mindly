import { useState } from "react";
import { FaArrowUpFromBracket } from "react-icons/fa6";
import { FiCheckCircle } from "react-icons/fi";
import { request, pdfBody } from "../services/api";
import { PrimaryButton } from "./Theme";

export default function BatchUpload({
  path,
  busy,
  setBusy,
  refresh,
  finished,
}) {
  const [items, setItems] = useState([]);
  const [dragging, drag] = useState(false);
  const pending = items.filter((item) => item.file);
  const failed = items.filter((item) => item.error);
  const uploaded = items.filter((item) => item.status === "Uploaded").length;
  const visible = busy
    ? items
    : items.filter((item) => item.status !== "Uploaded");
  const selected = busy ? items : pending;
  function choose(files) {
    if (busy || !files.length) return;
    setItems(
      Array.from(files, (file) => {
        try {
          pdfBody(file);
          return { name: file.name, file, status: "Ready" };
        } catch (error) {
          return { name: file.name, error: error.message };
        }
      }),
    );
  }
  function update(item, changes) {
    setItems((rows) => rows.map((row) => (row === item ? changes : row)));
  }
  async function submit() {
    if (busy) return;
    setBusy(true);
    try {
      // One request at a time bounds memory and preserves per-file outcomes.
      for (const item of pending) {
        const uploading = { name: item.name, status: "Uploading…" };
        update(item, uploading);
        try {
          await request(path + "/documents", pdfBody(item.file));
          update(uploading, { name: item.name, status: "Uploaded" });
          refresh();
        } catch (error) {
          const retry =
            !error.status || error.status === 429 || error.status >= 500;
          update(uploading, {
            name: item.name,
            error: error.message,
            file: retry ? item.file : null,
          });
          if ([401, 403, 404, 429].includes(error.status)) break;
        }
      }
    } finally {
      setBusy(false);
      refresh();
      finished();
    }
  }
  return (
    <>
      <div className="upload-strip">
        <label
          className={
            "upload-box" + (dragging || selected.length ? " file-selected" : "")
          }
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) drag(true);
          }}
          onDragLeave={() => drag(false)}
          onDrop={(e) => {
            e.preventDefault();
            drag(false);
            choose(e.dataTransfer.files);
          }}
        >
          <span className="upload-icon" aria-hidden="true">
            <FaArrowUpFromBracket />
          </span>
          <div>
            <b>
              {selected.length === 1
                ? selected[0].name
                : selected.length
                  ? selected.length + " files selected"
                  : "Drop PDFs or browse"}
            </b>
            <span>
              Text or scanned PDFs · Under 10 MB and up to 300 pages each
            </span>
          </div>
          <input
            type="file"
            multiple
            accept="application/pdf,.pdf"
            disabled={busy}
            onChange={(e) => {
              choose(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <PrimaryButton
          className="upload-button"
          onClick={submit}
          disabled={!pending.length || busy}
        >
          {busy
            ? "Uploading…"
            : failed.length && pending.length
              ? "Upload remaining (" + pending.length + ")"
              : pending.length > 1
                ? "Upload " + pending.length + " PDFs"
                : "Upload PDF"}
        </PrimaryButton>
      </div>
      {items.length > 0 && (
        <div className="batch">
          <div className="row">
            <small role="status">
              {!busy && uploaded > 0 && <FiCheckCircle aria-hidden="true" />}
              {uploaded} of {items.length} uploaded
              {failed.length ? " · " + failed.length + " unsuccessful" : ""}
              {!busy && uploaded > 0 && ". Check processing status below."}
            </small>
            <button disabled={busy} onClick={() => setItems([])}>
              {visible.length ? "Clear list" : "Dismiss"}
            </button>
          </div>
          {visible.length > 0 && (
            <ul aria-label="Upload status">
              {visible.map((item, index) => (
                <li key={index}>
                  {item.name}
                  <span className={item.error ? "issue" : ""}>
                    {item.error || item.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
