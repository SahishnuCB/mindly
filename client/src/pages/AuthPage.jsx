import { useNavigate } from "react-router-dom";
import { useState } from "react";
import "./Site.css";
import Network from "../components/Network";

export default function AuthPage({ initialMode = "login" }) {
const navigate = useNavigate();
const [notice, setNotice] = useState("");

const isSignup = initialMode === "signup";
  function handleSubmit(event) {
    event.preventDefault();

    if (isSignup) {
      setNotice("Connect your signup API to enable account creation.");
    } else {
      setNotice("Connect your login API to enable sign in.");
    }
  }

function changeMode(nextMode) {
  setNotice("");
  navigate(nextMode === "signup" ? "/signup" : "/login");
}

  

  return (
    <div className="site-page auth-page">
      <Network />

      <header className="site-header auth-header">
        <a className="brand" href="/">
          <span className="brand-symbol">
            <i /><i /><i />
          </span>
          <span>mindly</span>
        </a>

        <a className="back-link" href="/">
          ← Back
        </a>
      </header>

      <main className="auth-main">
        <section className="auth-intro">
          <p className="eyebrow">YOUR IDEAS, CONNECTED</p>

          <h1>
            Make your study materials work together.
          </h1>

          <div className="study-illustration">
            <svg viewBox="0 0 420 270">
              <g className="illustration-lines">
                <path d="M210 133 L86 54 M210 133 L334 54 M210 133 L86 218 M210 133 L334 218" />
              </g>

              <g className="illustration-boxes">
                <rect x="43" y="15" width="86" height="78" rx="15" />
                <rect x="291" y="15" width="86" height="78" rx="15" />
                <rect x="43" y="179" width="86" height="78" rx="15" />
                <rect x="291" y="179" width="86" height="78" rx="15" />
                <rect className="illustration-center" x="157" y="83" width="106" height="100" rx="19" />
              </g>

              <g className="illustration-symbols">
                <path d="M68 39h36v31H68z M74 48h24 M74 57h17" />
                <path d="M312 43q18-14 36 0v30q-18-14-36 0z M348 43q18-14 36 0v30q-18-14-36 0z" />
                <path d="M65 204l8 8 13-15 M91 207h23 M65 229l8 8 13-15 M91 232h23" />
                <path d="M313 240v-18 M330 240v-30 M347 240v-43 M364 240v-56" />
                <path d="M181 124l29-15 29 15-29 15z M190 130v22q20 16 40 0v-22 M239 125v19" />
              </g>
            </svg>
          </div>
        </section>

        <section className="auth-panel">
          <div className="auth-heading">
            <h2>
              {isSignup ? "Create your account" : "Welcome back"}
            </h2>

            <p>
              {isSignup
                ? "Get started with Mindly"
                : "Log in to continue to Mindly"}
            </p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {isSignup && (
              <label>
                Full name
                <input
                  type="text"
                  name="name"
                  placeholder="Enter your full name"
                  autoComplete="name"
                  required
                />
              </label>
            )}

            <label>
              Email address
              <input
                type="email"
                name="email"
                placeholder="Enter your email address"
                autoComplete="email"
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                name="password"
                placeholder="Enter your password"
                autoComplete={
                  isSignup ? "new-password" : "current-password"
                }
                minLength={8}
                required
              />
            </label>

            {isSignup && (
              <label>
                Confirm password
                <input
                  type="password"
                  name="confirmPassword"
                  placeholder="Confirm your password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </label>
            )}

            {!isSignup && (
              <a
                className="forgot-link"
                href="#forgot-password"
                onClick={(event) => {
                  event.preventDefault();
                  setNotice("Password reset will be available after API integration.");
                }}
              >
                Forgot password?
              </a>
            )}

            <button
              className="button button-primary auth-submit"
              type="submit"
            >
              {isSignup ? "Create account" : "Log in"}
            </button>

            {notice && (
              <p className="auth-notice" role="status">
                {notice}
              </p>
            )}
          </form>

          <p className="auth-switch">
            {isSignup
              ? "Already have an account?"
              : "Don't have an account?"}{" "}

            <button
              type="button"
              onClick={() => changeMode(isSignup ? "login" : "signup")}
            >
              {isSignup ? "Log in" : "Sign up"}
            </button>
          </p>
        </section>
      </main>
    </div>
  );
}
