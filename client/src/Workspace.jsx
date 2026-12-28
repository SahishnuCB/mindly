import { FaArrowUpFromBracket } from "react-icons/fa6";
import { FiFileText } from "react-icons/fi";
import Graph from "./components/graph";
import { useState, useEffect } from "react";
import { list, request, pdfBody } from "./services/api";

export default function Workspace() {
  const [spaces, setSpaces] = useState([]);
  const [id, select] = useState("");
  const [busy, wait] = useState(true);
  const [error, report] = useState("");
  useEffect(() => {
    let live = true;
    list("/workspaces", "workspaces")
      .then((rows) => {
        if (live) {
          setSpaces(rows);
          select(rows[0]?.id || "");
        }
      })
      .catch((e) => {
        if (live) report(e.message);
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, []);
  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const rename = event.nativeEvent.submitter.value === "rename";
    wait(true);
    report("");
    try {
      const { workspace } = await request(
        "/workspaces" + (rename ? "/" + id : ""),
        { name: form.elements.title.value.trim() },
        rename ? "PATCH" : "POST",
      );
      setSpaces([workspace, ...spaces.filter((s) => s.id !== workspace.id)]);
      select(workspace.id);
      form.reset();
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="desk">
      <h1>
        My <span>workspaces</span>
      </h1>
      <form className="bar" onSubmit={save}>
        <select
          aria-label="Workspace"
          disabled={busy || !spaces.length}
          value={id}
          onChange={(e) => select(e.target.value)}
        >
          {!spaces.length && (
            <option value="">
              {busy ? "Loading…" : "Create your first workspace"}
            </option>
          )}
          {spaces.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          name="title"
          placeholder="Workspace name"
          aria-label="Workspace name"
          maxLength={120}
          pattern=".*\S.*"
          required
        />
        <button disabled={busy} className="cinema-primary">
          + Create
        </button>
        {id && (
          <button disabled={busy} value="rename">
            Rename selected
          </button>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      {!id && !busy && !error && (
        <p className="subtitle">
          Give your first workspace a name to start connecting your notes.
        </p>
      )}
      {id && <Library key={id} path={"/workspaces/" + id} />}
    </main>
  );
}

function Library({ path }) {
  const [docs, setDocs] = useState([]);
  const [revision, refresh] = useState(0);
  const [error, report] = useState("");
  const [upload, setUpload] = useState("");
  const [busy, wait] = useState(false);
  const [file, choose] = useState(null);
  useEffect(() => {
    let live = true,
      timer;
    async function load() {
      try {
        const rows = await list(path + "/documents", "documents");
        if (!live) return;
        setDocs(rows);
        report("");
        if (rows.some((d) => ["processing", "queued"].includes(d.job.status)))
          timer = setTimeout(load, 3000);
      } catch (e) {
        if (live) report(e.message);
      }
    }
    load();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [path, revision]);
  async function submit() {
    wait(true);
    setUpload("");
    try {
      await request(path + "/documents", pdfBody(file));
      choose(null);
      refresh((n) => n + 1);
    } catch (e) {
      setUpload(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="library">
      <aside className="panel">
        <div className="row">
          <h2>Documents</h2>
          <button onClick={() => refresh((n) => n + 1)}>Refresh</button>
        </div>
        <label
          className={file ? "upload-box file-selected" : "upload-box"}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!busy) choose(e.dataTransfer.files[0]);
          }}
        >
          <span className="upload-icon" aria-hidden="true">
            <FaArrowUpFromBracket />
          </span>
          <b>{file?.name || "Drop a PDF or browse"}</b>
          <span>Text or scanned PDF · Under 10 MB</span>
          <input
            type="file"
            accept="application/pdf"
            disabled={busy}
            onChange={(e) => {
              choose(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
        <button
          className="upload-button"
          onClick={submit}
          disabled={!file || busy}
        >
          {busy ? "Uploading…" : "Upload PDF"}
        </button>
        <p role="status">{upload || error}</p>
        {docs.map((d) => (
          <Document key={d.id} doc={d} path={path} />
        ))}
      </aside>
      <Graph
        path={path}
        version={
          revision +
          ":" +
          docs
            .filter((d) => d.job.status === "completed")
            .map((d) => d.id)
            .join(",")
        }
      />
    </div>
  );
}

const failureMessages = {
  OCR_UNAVAILABLE: "English OCR data is missing on the worker.",
  OCR_FAILED: "Could not read the scan. Try a clearer copy.",
  OCR_PAGE_TOO_LARGE: "Scan dimensions are too large. Resize the pages.",
  NO_EXTRACTABLE_TEXT: "No readable text found. Try a clearer scan.",
  PDF_PASSWORD_REQUIRED: "Unlock the PDF before uploading.",
  EXTRACTION_TIMEOUT: "Processing timed out. Try a shorter PDF.",
};

function Document({ doc, path }) {
  const [data, show] = useState(null);
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  async function summary() {
    if (data) return show(null);
    wait(true);
    report("");
    try {
      show(
        (await request(path + "/documents/" + doc.id + "/extraction"))
          .extraction.data,
      );
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <article>
      <b>
        <FiFileText aria-hidden="true" /> {doc.originalName}
      </b>
      <span role="status">
        {doc.job.status === "failed"
          ? failureMessages[doc.job.errorCode] ||
            "Processing failed. Try another PDF."
          : doc.job.status}
      </span>
      {doc.job.status === "completed" && (
        <button disabled={busy} onClick={summary}>
          {data ? "Close" : "Summary"}
        </button>
      )}
      {error}
      {data && (
        <p>
          {data.pageCount} {data.pageCount === 1 ? "page" : "pages"} ·{" "}
          {data.totalCharacterCount} characters ·{" "}
          {data.processedText?.totalSentenceCount} sentences
          {data.pages?.some((page) => page.ocr) && (
            <span>
              OCR pages ·{" "}
              {data.pages
                .filter((page) => page.ocr)
                .map((page) => page.pageNumber)
                .join(", ")}
            </span>
          )}
          <br />
          {data.concepts
            .slice(0, 10)
            .map((c) => c.name + " (" + c.frequency + ")")
            .join(", ") || "No concepts found"}
        </p>
      )}
    </article>
  );
}
