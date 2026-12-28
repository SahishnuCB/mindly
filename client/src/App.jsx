import { useEffect, useState } from "react";
import { FiShare2 } from "react-icons/fi";
import { request } from "./services/api";
import Workspace from "./Workspace";
import "./App.css";

const titles = {
  login: "Sign in",
  register: "Create account",
  "forgot-password": "Send reset link",
  "verify-email": "Verify email",
  "reset-password": "Reset password",
};
const linkMode = ["/verify-email", "/reset-password"].includes(
  location.pathname,
);
let token = new URLSearchParams(location.hash.slice(1)).get("token");
const initialMode = linkMode ? location.pathname.slice(1) : "login";
if (linkMode) history.replaceState(null, "", "/");

function Account({ onLogin }) {
  const [mode, setMode] = useState(token ? initialMode : "login");
  const [message, report] = useState("");
  const [busy, wait] = useState(false);
  const linked = ["verify-email", "reset-password"].includes(mode);
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (
      fields.password &&
      (Array.from(fields.password).length < 15 ||
        Array.from(fields.password).length > 128)
    )
      return report("Password must contain 15 to 128 characters.");
    if (linked) fields.token = token;
    wait(true);
    report("");
    try {
      const result = await request("/auth/" + mode, fields);
      if (result.user) return onLogin(result.user);
      token = null;
      setMode("login");
      report(result.message);
    } catch (error) {
      report(error.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="welcome">
      <section>
        <small>YOUR RESEARCH LIBRARY</small>
        <h1>
          Turn PDFs into
          <br />
          <em>concept graphs.</em>
        </h1>
        <p>
          Explore connections across papers and trace each idea back to the
          page.
        </p>
      </section>
      <form className="panel" onSubmit={submit}>
        <h2>{titles[mode]}</h2>
        <fieldset disabled={busy} key={mode}>
          {mode === "register" && (
            <label>
              Name
              <input required name="name" maxLength={120} />
            </label>
          )}
          {!linked && (
            <label>
              Email
              <input required type="email" name="email" maxLength={254} />
            </label>
          )}
          {mode !== "forgot-password" && (
            <label>
              {mode === "verify-email"
                ? "Repeat your registration password"
                : mode === "reset-password"
                  ? "New password"
                  : "Password"}
              <input
                required
                type="password"
                name="password"
                autoComplete={
                  ["reset-password", "register"].includes(mode)
                    ? "new-password"
                    : "current-password"
                }
              />
              <span>15–128 characters</span>
            </label>
          )}
          <button className="primary">
            {busy ? "Please wait…" : titles[mode]}
          </button>
          {mode === "login" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  report("");
                }}
              >
                Create account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("forgot-password");
                  report("");
                }}
              >
                Forgot password?
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode("login");
                report("");
                token = null;
              }}
            >
              Back to sign in
            </button>
          )}
        </fieldset>
        <p role="status">{message}</p>
      </form>
    </main>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [error, report] = useState("");
  useEffect(() => {
    let live = true;
    function expire() {
      setUser(null);
      report("Session expired. Sign in again.");
    }
    window.addEventListener("sessionexpired", expire);
    if (linkMode) setUser(null);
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
  async function logout() {
    try {
      await request("/auth/logout", {});
      location.replace("/");
    } catch (e) {
      report(e.message);
    }
  }
  return (
    <>
      <header>
        <strong>
          <FiShare2 /> Mindly
        </strong>
        {user && <button onClick={logout}>Sign out</button>}
      </header>
      {error && <p role="alert">{error}</p>}
      {user === undefined ? (
        <p>Opening library…</p>
      ) : user ? (
        <Workspace />
      ) : (
        <Account
          onLogin={(value) => {
            report("");
            setUser(value);
          }}
        />
      )}
    </>
  );
}
