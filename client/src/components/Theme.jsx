import { Link } from "react-router-dom";

export function SiteHeader({ children, onHome, auth = false }) {
  const header = auth ? "auth-header" : "polish-header";
  return (
    <header className={header}>
      <div className={header + "-inner"}>
        <Link
          className="brand"
          to="/"
          aria-label="Mindly home"
          onClick={onHome}
        >
          <span className="brand-symbol" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>mindly</span>
        </Link>
        {children}
      </div>
    </header>
  );
}

export function PrimaryButton({ className = "", ...props }) {
  return <button className={"cinema-primary " + className} {...props} />;
}

export function Panel({ as: Element = "section", className = "", ...props }) {
  return <Element className={"surface panel " + className} {...props} />;
}
