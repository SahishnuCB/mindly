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
  "check-email": [
    "Check your email",
    "Open the Mindly link in your inbox and enter your registration password to sign in. The link expires in 30 minutes.",
    "Resend verification email",
  ],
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
    "Enter your registration password to verify your email and sign in.",
    "Verify email",
  ],
  "reset-password": [
    "Reset your password",
    "Choose a new password for your Mindly account.",
    "Reset password",
  ],
};

export default function AuthPage({
  mode,
  token,
  email,
  notice,
  onLeave,
  onLogin,
}) {
  const navigate = useNavigate();
  const [message, report] = useState(notice);
  const [busy, wait] = useState(false);
  const [focus, setFocus] = useState(null);
  const [title, description, action] = copy[mode];
  const signup = mode === "register";
  const checkEmail = mode === "check-email";
  const [unavailable, setUnavailable] = useState(
    mode === "verify-email" && !/^[A-Za-z0-9_-]{43}$/.test(token || ""),
  );
  const linked = ["verify-email", "reset-password"].includes(mode);
  const newPassword = signup || mode === "reset-password";

  function instructions(address, notice) {
    onLeave();
    navigate("/check-email", {
      replace: true,
      state: { email: address.trim(), notice },
    });
  }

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
      const result = await request(
        checkEmail ? "/auth/resend-verification" : "/auth/" + mode,
        fields,
      );
      if (signup) return instructions(fields.email);
      if (checkEmail) return report(result.message);
      if (result.user) return onLogin(result.user);
      onLeave();
      navigate("/login", { replace: true, state: { notice: result.message } });
    } catch (error) {
      if (error.code === "EMAIL_UNVERIFIED")
        return instructions(fields.email, error.message);
      if (error.code === "LINK_UNAVAILABLE") setUnavailable(true);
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
            <h1 id="auth-title">{unavailable ? "Link unavailable" : title}</h1>
            <p>
              {unavailable
                ? message ||
                  "This link is incomplete. Open the full link in your email or request another one."
                : description}
            </p>
          </div>
          {unavailable ? (
            <div className="auth-form">
              <Link
                className="button button-primary auth-submit"
                to="/check-email"
                onClick={onLeave}
              >
                Request another link
              </Link>
            </div>
          ) : (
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
                    defaultValue={checkEmail ? email : undefined}
                    placeholder="Enter your email address"
                    autoComplete="email"
                    maxLength={254}
                  />
                </label>
              )}
              {checkEmail && (
                <small>
                  Can’t find it? Check your spam folder or request another link
                  for your registration email.
                </small>
              )}
              {!checkEmail && mode !== "forgot-password" && (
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
          )}
          {(checkEmail || unavailable) && (
            <p className="auth-switch">
              Registration expired?{" "}
              <Link to="/signup" onClick={onLeave}>
                Sign up again
              </Link>
            </p>
          )}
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
