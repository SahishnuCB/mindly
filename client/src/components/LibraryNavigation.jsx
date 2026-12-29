import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  FiGrid,
  FiList,
  FiFolder,
  FiMoreHorizontal,
  FiEdit2,
  FiTrash2,
  FiPlus,
  FiX,
  FiMenu,
  FiSearch,
  FiLogOut,
  FiFolderPlus,
  FiChevronDown,
} from "react-icons/fi";
import { PrimaryButton, SiteHeader } from "./Theme";

const dates = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});
export function Updated({ value }) {
  return <time dateTime={value}>{dates.format(new Date(value))}</time>;
}

export function Popover({ label, icon, children, className = "" }) {
  const root = useRef(null);
  useEffect(() => {
    const element = root.current;
    function dismiss(e) {
      if (!element.contains(e.target)) element.open = false;
    }
    function listen() {
      for (const event of ["pointerdown", "focusin"]) {
        if (element.open) document.addEventListener(event, dismiss);
        else document.removeEventListener(event, dismiss);
      }
    }
    element.addEventListener("toggle", listen);
    return () => {
      element.removeEventListener("toggle", listen);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  return (
    <details
      className={"popover " + className}
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          root.current.open = false;
          root.current.querySelector("summary").focus();
        }
      }}
    >
      <summary aria-label={label} title={label}>
        {icon}
      </summary>
      <div
        className="pop-content"
        onClick={(e) => {
          if (e.target.closest("button")) {
            root.current.open = false;
            root.current.querySelector("summary").focus();
          }
        }}
      >
        {children}
      </div>
    </details>
  );
}

export function WorkspaceActions({ space, edit, uploading }) {
  return (
    <Popover label={"Actions for " + space.name} icon={<FiMoreHorizontal />}>
      <button onClick={() => edit("Rename", space)}>
        <FiEdit2 />
        Rename workspace
      </button>
      <button
        disabled={uploading === space.id}
        onClick={() => edit("Delete", space)}
      >
        <FiTrash2 />
        Delete workspace
      </button>
    </Popover>
  );
}

export function Navigation({
  user,
  logout,
  spaces,
  active,
  create,
  query,
  search,
  searchLabel,
  busy,
}) {
  const drawer = useRef(null);
  function sidebar(mobile) {
    const close = () => drawer.current.close();
    return (
      <nav aria-label="Workspace navigation" className="side-nav">
        {mobile && (
          <button
            className="drawer-close"
            aria-label="Close navigation"
            onClick={close}
          >
            <FiX />
          </button>
        )}
        <PrimaryButton
          disabled={busy}
          onClick={() => {
            close();
            create();
          }}
        >
          <FiPlus />
          New Workspace
        </PrimaryButton>
        <Link
          to="/workspaces"
          onClick={close}
          aria-current={!active ? "page" : undefined}
        >
          <FiGrid />
          All workspaces
        </Link>
        {spaces.length > 0 && <h2>Recently updated</h2>}
        {spaces.slice(0, 8).map((space) => (
          <Link
            key={space.id}
            to={"/workspaces/" + space.id}
            aria-current={active === space.id ? "page" : undefined}
            title={space.name}
            onClick={close}
          >
            <FiFolder />
            <span>{space.name}</span>
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <>
      <SiteHeader>
        <button
          className="drawer-toggle"
          aria-label="Open navigation"
          onClick={() => drawer.current.showModal()}
        >
          <FiMenu />
        </button>
        <label className="top-search">
          <FiSearch />
          <input
            type="search"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <Popover
          className="account"
          label="Account menu"
          icon={
            <>
              <b>{Array.from(user.name.trim())[0]?.toUpperCase()}</b>
              <FiChevronDown />
            </>
          }
        >
          <strong>{user.name}</strong>
          <small>{user.email}</small>
          <button onClick={logout}>
            <FiLogOut />
            Sign out
          </button>
        </Popover>
      </SiteHeader>
      <div className="sidebar">{sidebar(false)}</div>
      <dialog className="drawer" ref={drawer} aria-label="Navigation">
        {sidebar(true)}
      </dialog>
    </>
  );
}

export function Library({ spaces, query, edit, layout, setLayout, uploading }) {
  const visible = spaces.filter((s) =>
    s.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="page-title">
        <h1>My workspaces</h1>
        {spaces.length > 0 && (
          <div
            className="view-switch"
            role="group"
            aria-label="Workspace layout"
          >
            <button
              aria-label="Grid view"
              title="Grid view"
              aria-pressed={layout === "grid"}
              onClick={() => setLayout("grid")}
            >
              <FiGrid />
            </button>
            <button
              aria-label="List view"
              title="List view"
              aria-pressed={layout === "list"}
              onClick={() => setLayout("list")}
            >
              <FiList />
            </button>
          </div>
        )}
      </div>
      {!spaces.length ? (
        <div className="empty library-empty">
          <FiFolderPlus aria-hidden="true" />
          <h2>Create your first workspace</h2>
          <p>
            Keep PDFs for a course or research topic together and explore the
            connections between them.
          </p>
          <PrimaryButton disabled={!!uploading} onClick={() => edit("Create")}>
            Create Workspace
          </PrimaryButton>
        </div>
      ) : !visible.length ? (
        <p role="status">No matching workspaces. Try another name.</p>
      ) : (
        <>
          <PrimaryButton
            className="mobile-create"
            disabled={!!uploading}
            onClick={() => edit("Create")}
          >
            <FiPlus />
            New Workspace
          </PrimaryButton>
          <div key={layout} className={"space-cards " + layout}>
            {visible.map((space) => (
              <div className="space-entry" key={space.id}>
                <Link to={"/workspaces/" + space.id}>
                  <FiFolder aria-hidden="true" />
                  <strong>{space.name}</strong>
                  <span>
                    {space.documentCount}{" "}
                    {space.documentCount === 1 ? "PDF" : "PDFs"}
                  </span>
                  <small>
                    Updated <Updated value={space.updatedAt} />
                  </small>
                </Link>
                <WorkspaceActions
                  space={space}
                  edit={edit}
                  uploading={uploading}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
