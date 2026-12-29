import { useEffect, useRef, useState } from "react";
import { request } from "../services/api";
import { Panel, PrimaryButton } from "./Theme";

export default function LibraryDialog({
  kind,
  name,
  url,
  action,
  close,
  saved,
}) {
  const dialog = useRef(null);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const creating = action === "Create";
  const editing = creating || action === "Rename";
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    if (editing) element.querySelector("input").select();
    return () => element.close();
  }, [editing]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const body = editing
      ? { name: event.currentTarget.elements.title.value.trim() }
      : undefined;
    wait(true);
    report("");
    try {
      const result = await request(
        url,
        body,
        creating ? "POST" : editing ? "PATCH" : "DELETE",
      );
      saved(result);
      close();
    } catch (e) {
      report(e.message);
      wait(false);
    }
  }

  return (
    <Panel
      as="dialog"
      ref={dialog}
      className="library-dialog"
      aria-labelledby="edit-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <h2 id="edit-title">
          {action} {kind}
        </h2>
        {editing ? (
          <label>
            {creating ? "Workspace name" : "New " + kind + " name"}
            <input
              name="title"
              defaultValue={name}
              required
              pattern=".*\S.*"
              disabled={busy}
              maxLength={kind === "workspace" ? 120 : 255}
            />
          </label>
        ) : (
          <p>
            Delete <strong>{name}</strong>
            {kind === "workspace"
              ? " and all its PDFs, concepts and sources"
              : " and its source evidence"}
            ? This cannot be undone.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="bar">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <PrimaryButton disabled={busy}>
            {busy
              ? "Please wait…"
              : creating
                ? "Create workspace"
                : editing
                  ? "Save changes"
                  : "Delete " + kind}
          </PrimaryButton>
        </div>
      </form>
    </Panel>
  );
}
