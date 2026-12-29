import { useEffect, useEffectEvent, useState } from "react";
import {
  BrowserRouter,
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { request } from "./services/api";
import LandingPage from "./pages/LandingPage";
import AuthPage from "./pages/AuthPage";
import Network from "./components/Network";
import Workspace from "./Workspace";
import "./Upload.css";
import "./App.css";

// Keep email tokens out of browser history, storage and navigation state.
function readEmailLink() {
  const mode = location.pathname.slice(1);
  if (!["verify-email", "reset-password"].includes(mode)) return null;
  const token = new URLSearchParams(location.hash.slice(1)).get("token");
  history.replaceState(null, "", "/");
  return { mode, token };
}
const initialLink = readEmailLink();

function Mindly() {
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const [link, setLink] = useState(initialLink);
  const [user, setUser] = useState(undefined);
  const [error, report] = useState("");

  const expire = useEffectEvent(() => {
    setUser(null);
    navigate("/login", {
      replace: true,
      state: { notice: "Session expired. Sign in again." },
    });
  });
  useEffect(() => {
    let live = true;
    window.addEventListener("sessionexpired", expire);
    if (initialLink) setUser(null);
    else
      request("/auth/me")
        .then((data) => {
          if (live) setUser(data.user);
        })
        .catch((e) => {
          if (live) {
            setUser(null);
            if (e.status !== 401) report(e.message);
          }
        });
    return () => {
      live = false;
      window.removeEventListener("sessionexpired", expire);
    };
  }, []);

  function finishLink() {
    if (initialLink) initialLink.token = null;
    setLink(null);
  }

  async function logout() {
    try {
      await request("/auth/logout", {});
      location.replace("/");
    } catch (e) {
      report(e.message);
    }
  }

  if (user === undefined)
    return (
      <div className="opening" role="status">
        Opening Mindly…
      </div>
    );
  if (user)
    return (
      <div className="site-page screen workspace">
        <Network />
        <header className="polish-header">
          <div className="polish-header-inner">
            <Link className="brand" to="/" aria-label="Mindly home">
              <span className="brand-symbol" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>mindly</span>
            </Link>
            <button className="button button-quiet" onClick={logout}>
              Sign out
            </button>
          </div>
        </header>
        {error && <p role="alert">{error}</p>}
        <Workspace />
      </div>
    );

  const mode =
    link?.mode ??
    {
      "/login": "login",
      "/signup": "register",
      "/check-email": "check-email",
      "/forgot-password": "forgot-password",
    }[pathname];
  if (mode)
    return (
      <AuthPage
        key={mode}
        mode={mode}
        token={link?.token}
        email={state?.email}
        notice={state?.notice || error}
        onLeave={finishLink}
        onLogin={(value) => {
          finishLink();
          report("");
          setUser(value);
          navigate("/", { replace: true });
        }}
      />
    );
  return <LandingPage />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Mindly />
    </BrowserRouter>
  );
}
