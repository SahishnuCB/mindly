import { processingLabel, processingFailure } from "./services/processing";
import LibraryDialog from "./components/LibraryDialog";
import BatchUpload from "./components/BatchUpload";
import {
  Library,
  Navigation,
  WorkspaceActions,
  Popover,
  Updated,
} from "./components/LibraryNavigation";
import {
  FiFileText,
  FiChevronRight,
  FiShare2,
  FiRefreshCw,
  FiMoreHorizontal,
  FiEdit2,
  FiTrash2,
} from "react-icons/fi";
import Graph from "./components/graph";
import { useState, useEffect } from "react";
import { Link, useMatch, useNavigate, useLocation } from "react-router-dom";
import { list, request } from "./services/api";

export default function Workspace({ user, logout, sessionError }) {
  const [spaces, setSpaces] = useState(null);
  const [revision, refresh] = useState(0);
  const [error, report] = useState("");
  const [dialog, open] = useState(null);
  const [layout, setLayout] = useState("grid");
  const [uploading, setUploading] = useState("");
  const [filter, setFilter] = useState({});
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const query = filter.path === pathname ? filter.value : "";
  function search(value) {
    setFilter({ path: pathname, value });
  }
  const detail = useMatch("/workspaces/:id");
  const graph = useMatch("/workspaces/:id/graph");
  const id = (detail || graph)?.params.id;
  const selected = spaces?.find((space) => space.id === id);
  useEffect(() => {
    let live = true;
    list("/workspaces", "workspaces")
      .then((rows) => {
        if (live) setSpaces(rows);
      })
      .catch((e) => {
        if (live) report(e.message);
      });
    return () => {
      live = false;
    };
  }, [revision, id]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  function edit(action, space) {
    open({ action, space });
  }
  function saved({ workspace, warning }) {
    report(warning || "");
    search("");
    if (workspace) {
      setSpaces((rows) => [
        { documentCount: dialog.space?.documentCount || 0, ...workspace },
        ...(rows || []).filter((s) => s.id !== workspace.id),
      ]);
      if (!dialog.space) navigate("/workspaces/" + workspace.id);
    } else {
      setSpaces((rows) => rows.filter((s) => s.id !== dialog.space.id));
      if (id === dialog.space.id) navigate("/workspaces", { replace: true });
    }
    refresh((n) => n + 1);
  }
  const label = graph
    ? "Find concept"
    : detail
      ? "Search documents"
      : "Search workspaces";
  return (
    <>
      <Navigation
        user={user}
        logout={logout}
        spaces={spaces || []}
        active={id}
        busy={!!uploading}
        create={() => edit("Create")}
        query={query}
        search={search}
        searchLabel={label}
      />
      <main className="desk">
        {(error || sessionError) && (
          <p role="alert">
            {error || sessionError}
            {error && (
              <button
                onClick={() => {
                  report("");
                  refresh((n) => n + 1);
                }}
              >
                Refresh
              </button>
            )}
          </p>
        )}
        {uploading && uploading !== id && (
          <p role="status">
            <Link to={"/workspaces/" + uploading}>Upload in progress</Link>
          </p>
        )}
        {!spaces ? (
          !error && <p role="status">Loading workspaces…</p>
        ) : !id ? (
          <Library
            spaces={spaces}
            query={query}
            edit={edit}
            layout={layout}
            setLayout={setLayout}
            uploading={uploading}
          />
        ) : !selected ? (
          <p role="alert">
            Workspace unavailable.{" "}
            <Link to="/workspaces">Return to your library</Link>
          </p>
        ) : (
          <>
            <nav className="crumbs" aria-label="Breadcrumb">
              <Link to="/workspaces">Workspaces</Link>
              <FiChevronRight />
              <span>{selected.name}</span>
            </nav>
            <div className="page-title">
              <h1>{selected.name}</h1>
              <WorkspaceActions
                space={selected}
                edit={edit}
                uploading={uploading}
              />
            </div>
          </>
        )}
        {spaces
          ?.filter((space) => space.id === id || space.id === uploading)
          .map((space) => (
            <div key={space.id} hidden={space.id !== id}>
              <WorkspaceDetail
                path={"/workspaces/" + space.id}
                graph={!!graph && space.id === id}
                query={query}
                search={search}
                busy={!!uploading}
                setBusy={(value) => setUploading(value ? space.id : "")}
                changed={() => refresh((n) => n + 1)}
              />
            </div>
          ))}
        {dialog && (
          <LibraryDialog
            action={dialog.action}
            name={dialog.space?.name}
            kind="workspace"
            url={
              dialog.space ? "/workspaces/" + dialog.space.id : "/workspaces"
            }
            saved={saved}
            close={() => open(null)}
          />
        )}
      </main>
    </>
  );
}

function WorkspaceDetail({
  path,
  graph,
  query,
  search,
  busy,
  setBusy,
  changed,
}) {
  const [docs, setDocs] = useState([]);
  const [revision, refresh] = useState(0);
  const [error, report] = useState("");
  const [notice, notify] = useState("");
  const reload = () => refresh((n) => n + 1);
  const modified = () => {
    reload();
    changed();
  };
  const filtered = docs.filter((d) =>
    d.originalName.toLowerCase().includes(query.trim().toLowerCase()),
  );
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

  return (
    <>
      <div className="tab-row">
        <nav aria-label="Workspace views">
          <Link to={path} aria-current={!graph ? "page" : undefined}>
            <FiFileText />
            Documents
          </Link>
          <Link to={path + "/graph"} aria-current={graph ? "page" : undefined}>
            <FiShare2 />
            Knowledge Graph
          </Link>
        </nav>
        <button aria-label="Refresh" title="Refresh" onClick={modified}>
          <FiRefreshCw />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <section hidden={graph} className="documents" aria-label="Documents">
        <BatchUpload
          path={path}
          busy={busy}
          setBusy={setBusy}
          refresh={reload}
          finished={changed}
        />
        {docs.length > 0 && (
          <div className="file-head">
            <span>Name</span>
            <span>Processing status</span>
            <span>Added</span>
          </div>
        )}
        {docs.length > 0 && !filtered.length && (
          <p role="status">No PDFs match this search.</p>
        )}
        {filtered.map((d) => (
          <Document
            key={d.id + (d.job.status === "completed" ? d.job.updatedAt : "")}
            doc={d}
            path={path}
            disabled={busy}
            refresh={modified}
            notify={notify}
          />
        ))}
      </section>
      {graph && (
        <Graph
          path={path}
          query={query}
          search={search}
          version={
            revision +
            ":" +
            docs
              .filter((d) => d.job.status === "completed")
              .map((d) => d.id + d.job.updatedAt)
              .join(",")
          }
        />
      )}
    </>
  );
}

function Document({ doc, path, disabled, refresh, notify }) {
  const [action, edit] = useState("");
  const url = path + "/documents/" + doc.id;
  const status = doc.job.status;
  async function queue(operation) {
    wait(true);
    report("");
    try {
      await request(url + "/" + operation, {});
      show(null);
      refresh();
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  const [data, show] = useState(null);
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  async function summary() {
    if (data) return show(null);
    wait(true);
    report("");
    try {
      show((await request(url + "/extraction")).extraction.data);
    } catch (e) {
      report(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <article className="file-row">
      <b>
        <FiFileText aria-hidden="true" /> {doc.originalName}
      </b>
      <span role="status" className={"state " + status}>
        {processingLabel(doc.job)}
      </span>
      <Updated value={doc.createdAt} />
      <div className="file-actions">
        {doc.job.status === "completed" && (
          <button disabled={busy} onClick={summary}>
            {data ? "Close" : "Summary"}
          </button>
        )}

        <Popover
          label={"Manage " + doc.originalName}
          icon={<FiMoreHorizontal />}
        >
          <button disabled={disabled || busy} onClick={() => edit("Rename")}>
            <FiEdit2 />
            Rename
          </button>
          {status === "failed" && (
            <button disabled={busy || disabled} onClick={() => queue("retry")}>
              <FiRefreshCw />
              Retry
            </button>
          )}
          {status === "completed" && (
            <button
              disabled={busy || disabled}
              onClick={() => queue("reprocess")}
            >
              <FiRefreshCw />
              Reprocess
            </button>
          )}
          <button
            disabled={busy || disabled || status === "processing"}
            onClick={() => edit("Delete")}
          >
            <FiTrash2 />
            Delete
          </button>
        </Popover>
      </div>
      {status === "failed" && (
        <p role="alert" className="processing-error">
          {processingFailure(doc.job.errorCode)}
        </p>
      )}
      {action && (
        <LibraryDialog
          kind="document"
          action={action}
          url={url}
          name={doc.originalName}
          close={() => edit("")}
          saved={({ warning }) => {
            notify(warning || "");
            refresh();
          }}
        />
      )}
      {error && <p role="alert">{error}</p>}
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
