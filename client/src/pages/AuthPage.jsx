import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiArrowLeft } from "react-icons/fi";
import { request } from "../services/api";
import AuthCompanion from "../components/AuthCompanion";
import Network from "../components/Network";
import "./Site.css";
import "./AuthPolish.css";

const copy = {
  login: ["Welcome back", "Log in to your Mindly workspace.", "Log in"],
  register: [
    "Create your account",
    "Start connecting your ideas.",
    "Create account",
  ],
  "forgot-password": [
    "Forgot password?",
    "Enter your email to get a reset link.",
    "Send reset link",
  ],
  "verify-email": [
    "Verify your email",
    "Enter your registration password to finish setting up your account.",
    "Verify email",
  ],
  "reset-password": [
    "Reset your password",
    "Choose a new password for your Mindly account.",
    "Reset password",
  ],
};

export default function AuthPage({ mode, token, notice, onLeave, onLogin }) {
  const navigate = useNavigate();
  const [message, report] = useState(notice);
  const [busy, wait] = useState(false);
  const [focus, setFocus] = useState(null);
  const [title, description, action] = copy[mode];
  const signup = mode === "register";
  const linked = ["verify-email", "reset-password"].includes(mode);
  const newPassword = signup || mode === "reset-password";

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (fields.password) {
      const length = Array.from(fields.password).length;
      if (length < 15 || length > 128)
        return report("Password must contain 15 to 128 characters.");
    }
    if (signup && fields.password !== fields.confirmPassword)
      return report("Passwords do not match.");
    delete fields.confirmPassword;
    if (linked) {
      if (!token)
        return report(
          "This link is incomplete. Open the link from your email.",
        );
      fields.token = token;
    }
    wait(true);
    report("");
    try {
      const result = await request("/auth/" + mode, fields);
      if (result.user) return onLogin(result.user);
      onLeave();
      navigate("/login", { replace: true, state: { notice: result.message } });
    } catch (error) {
      report(error.message);
    } finally {
      wait(false);
    }
  }

  return (
    <div className="site-page auth-page auth-polish">
      <Network />
      <header className="auth-header">
        <div className="auth-header-inner">
          <Link
            className="brand"
            to="/"
            aria-label="Mindly home"
            onClick={onLeave}
          >
            <span className="brand-symbol" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>mindly</span>
          </Link>
          <Link className="back-link" to="/" onClick={onLeave}>
            <FiArrowLeft aria-hidden="true" /> Back to home
          </Link>
        </div>
      </header>
      <main className="auth-main">
        <div className="auth-companion-area">
          <AuthCompanion
            target={focus?.type === "password" ? null : focus}
            privateField={focus?.type === "password" ? focus.name : null}
          />
        </div>
        <section className="auth-panel" aria-labelledby="auth-title">
          <div className="auth-heading">
            <h1 id="auth-title">{title}</h1>
            <p>{description}</p>
          </div>
          <form
            className="auth-form"
            onSubmit={submit}
            aria-busy={busy}
            onFocusCapture={(e) =>
              setFocus(e.target instanceof HTMLInputElement ? e.target : null)
            }
            onBlurCapture={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setFocus(null);
            }}
          >
            {signup && (
              <label>
                Full name
                <input
                  required
                  disabled={busy}
                  type="text"
                  name="name"
                  placeholder="Enter your full name"
                  autoComplete="name"
                  maxLength={120}
                />
              </label>
            )}
            {!linked && (
              <label>
                Email address
                <input
                  required
                  disabled={busy}
                  type="email"
                  name="email"
                  placeholder="Enter your email address"
                  autoComplete="email"
                  maxLength={254}
                />
              </label>
            )}
            {mode !== "forgot-password" && (
              <label>
                {mode === "reset-password" ? "New password" : "Password"}
                <input
                  required
                  disabled={busy}
                  type="password"
                  name="password"
                  placeholder="Enter your password"
                  autoComplete={
                    newPassword ? "new-password" : "current-password"
                  }
                  aria-describedby={newPassword ? "password-hint" : undefined}
                />
                {newPassword && (
                  <small id="password-hint">15–128 characters</small>
                )}
              </label>
            )}
            {signup && (
              <label>
                Confirm password
                <input
                  required
                  disabled={busy}
                  type="password"
                  name="confirmPassword"
                  placeholder="Confirm your password"
                  autoComplete="new-password"
                />
              </label>
            )}
            {mode === "login" && (
              <button
                className="forgot-link"
                type="button"
                disabled={busy}
                onClick={() => navigate("/forgot-password")}
              >
                Forgot password?
              </button>
            )}
            <button
              className="button button-primary auth-submit"
              type="submit"
              disabled={busy}
            >
              {busy ? "Please wait…" : action}
            </button>
            {message && (
              <p className="auth-notice" role="status">
                {message}
              </p>
            )}
          </form>
          <p className="auth-switch">
            {signup
              ? "Already have an account? "
              : mode === "login"
                ? "Don't have an account? "
                : ""}
            <Link
              to={mode === "login" ? "/signup" : "/login"}
              onClick={onLeave}
            >
              {mode === "login" ? "Sign up" : "Log in"}
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
