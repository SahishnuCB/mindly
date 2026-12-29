import { useEffect, useState } from "react";
import { request } from "../services/api";
import { Panel } from "./Theme";

export default function Graph({ path, version, query, search }) {
  const [graph, setGraph] = useState(null);
  const [error, report] = useState("");
  useEffect(() => {
    let live = true;
    report("");
    request(path + "/graph")
      .then((result) => {
        if (live) setGraph(result.graph);
      })
      .catch((e) => {
        if (live) report(e.message);
      });
    return () => {
      live = false;
    };
  }, [path, version]);
  return (
    <Panel className="graph-view">
      <h2>Concept graph</h2>
      {error ? (
        <p role="alert">{error} Use Refresh to retry.</p>
      ) : !graph ? (
        <p>Loading graph…</p>
      ) : graph.nodes.length ? (
        <Explorer
          graph={graph}
          path={path + "/graph"}
          version={version}
          query={query}
          search={search}
        />
      ) : (
        <div className="empty">
          <b>No concepts yet</b>
          <p>
            Upload an English PDF or scan. Connections will appear here after
            processing.
          </p>
        </div>
      )}
    </Panel>
  );
}

function Explorer({ graph: { nodes, edges }, path, version, query, search }) {
  const [id, select] = useState(nodes[0].id);
  const [relation, inspect] = useState(null);
  const [page, move] = useState(0);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const focus = byId.get(id) || nodes[0];
  const matches = nodes.filter((n) =>
    n.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const links = edges.filter((e) =>
    [e.sourceConceptId, e.targetConceptId].includes(focus.id),
  );
  function open(node) {
    select(node.id);
    inspect(null);
    search("");
    move(0);
  }
  const selected = links.find((e) => e.id === relation);
  const url =
    path +
    (selected ? "/relationships/" + selected.id : "/concepts/" + focus.id) +
    "/sources";
  return (
    <>
      <p>
        {nodes.length} {nodes.length === 1 ? "concept" : "concepts"} ·{" "}
        {edges.length} {edges.length === 1 ? "relationship" : "relationships"}
      </p>
      <div className="bar">
        <select
          aria-label="Explore concept"
          value={query ? "" : focus.id}
          onChange={(e) => open(byId.get(e.target.value))}
        >
          {query && (
            <option value="" disabled>
              {matches.length} matches
            </option>
          )}
          {matches.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name} ({n.frequency})
            </option>
          ))}
        </select>
      </div>
      <div className="exploration">
        <div>
          <div className="map preview-graph">
            <button
              className="hub preview-node central"
              aria-pressed={!selected}
              onClick={() => inspect(null)}
            >
              {focus.name}
              <span>
                {focus.frequency}{" "}
                {focus.frequency === 1 ? "mention" : "mentions"}
              </span>
            </button>
            <div>
              {links.length === 0 && (
                <p>No relationships found for this concept.</p>
              )}
              {links.slice(page, page + 6).map((edge) => {
                const outgoing = edge.sourceConceptId === focus.id;
                const other = byId.get(
                  outgoing ? edge.targetConceptId : edge.sourceConceptId,
                );
                return (
                  <div key={edge.id} className="branch">
                    <button
                      className="preview-node"
                      aria-pressed={selected?.id === edge.id}
                      onClick={() => inspect(edge.id)}
                    >
                      {outgoing ? "→ " : "← "}
                      {edge.type.replaceAll("_", " ")}
                      {outgoing ? " →" : " ←"}
                    </button>
                    <button
                      className="preview-node"
                      onClick={() => open(other)}
                    >
                      {other.name}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
          {links.length > 6 && (
            <div className="row">
              <button disabled={!page} onClick={() => move(page - 6)}>
                Previous links
              </button>
              <button
                disabled={page + 6 >= links.length}
                onClick={() => move(page + 6)}
              >
                More links
              </button>
            </div>
          )}
          <p>
            Select a concept to explore it or an arrow to read its sources.
            Check inferred links against the text.
          </p>
        </div>
        <section className="sources">
          <h2>
            Sources ·{" "}
            {selected
              ? [
                  byId.get(selected.sourceConceptId).name,
                  selected.type.replaceAll("_", " "),
                  byId.get(selected.targetConceptId).name,
                ].join(" ")
              : focus.name}
          </h2>
          <Evidence key={url + version} url={url} />
        </section>
      </div>
    </>
  );
}

function Evidence({ url }) {
  const [offset, move] = useState(0);
  const [data, set] = useState(null);
  const [error, report] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    set(null);
    report("");
    request(url + "?limit=5&offset=" + offset)
      .then((result) => {
        if (live) set(result);
      })
      .catch((e) => {
        if (live) report(e.message);
      });
    return () => {
      live = false;
    };
  }, [url, offset, attempt]);
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={() => retry(attempt + 1)}>Retry</button>
      </p>
    );
  if (!data) return <p>Loading evidence…</p>;
  return (
    <>
      {data.sources.map((s) => (
        <article key={s.documentId}>
          <b>{s.originalName}</b> · {s.pages.length === 1 ? "Page" : "Pages"}{" "}
          {s.pages.join(", ")}
          {s.evidence.map((item) => (
            <blockquote key={item.pageNumber + "-" + item.startOffset}>
              {item.quote}
              <span>
                Page {item.pageNumber}
                {item.ocr && " · OCR · Verify against the scan"}
              </span>
            </blockquote>
          ))}
        </article>
      ))}
      {offset > 0 && (
        <button onClick={() => move(offset - 5)}>Previous sources</button>
      )}
      {data.pagination.hasMore && (
        <button onClick={() => move(offset + 5)}>More sources</button>
      )}
    </>
  );
}
