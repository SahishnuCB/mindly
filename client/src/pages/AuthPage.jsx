import { useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowLeft } from "react-icons/fi";

import AuthCompanion from "../components/AuthCompanion";

import "./Site.css";
import "./AuthPolish.css";

const idleFocus = {
  target: null,
  privateField: null,
};

export default function AuthPage({ initialMode = "login" }) {
  return (
    <AuthScreen
      key={initialMode}
      isSignup={initialMode === "signup"}
    />
  );
}

function AuthScreen({ isSignup }) {
  const [notice, setNotice] = useState("");
  const [focus, setFocus] = useState(idleFocus);

  function handleFocus(event) {
    const field = event.target;

    if (!(field instanceof HTMLInputElement)) {
      setFocus(idleFocus);
      return;
    }

    if (
      field.name === "password" ||
      field.name === "confirmPassword"
    ) {
      setFocus({
        target: null,
        privateField: field.name,
      });

      return;
    }

    setFocus({
      target: field,
      privateField: null,
    });
  }

  function handleBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setFocus(idleFocus);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (isSignup) {
      const formData = new FormData(event.currentTarget);

      if (
        formData.get("password") !==
        formData.get("confirmPassword")
      ) {
        setNotice("Passwords do not match.");
        return;
      }

      setNotice(
        "Connect your signup API to enable account creation."
      );
    } else {
      setNotice(
        "Connect your login API to enable sign in."
      );
    }
  }

  return (
    <div className="site-page auth-page auth-polish">

      {/* Navigation */}

      <header className="auth-header">
        <div className="auth-header-inner">

          <Link
            className="brand"
            to="/"
            aria-label="Mindly home"
          >
            <span className="brand-symbol" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>

            <span>mindly</span>
          </Link>

          <Link className="back-link" to="/">
            <FiArrowLeft aria-hidden="true" />
            Back to home
          </Link>

        </div>
      </header>

      <main className="auth-main">

        {/* Mindly companion */}

        <div className="auth-companion-area">
          <AuthCompanion
            target={focus.target}
            privateField={focus.privateField}
          />
        </div>

        {/* Authentication form */}

        <section
          className="auth-panel"
          aria-labelledby="auth-title"
        >
          <div className="auth-heading">
            <h1 id="auth-title">
              {isSignup
                ? "Create your account"
                : "Welcome back"}
            </h1>

            <p>
              {isSignup
                ? "Start connecting your ideas."
                : "Log in to your Mindly workspace."}
            </p>
          </div>

          <form
            className="auth-form"
            onSubmit={handleSubmit}
            onFocusCapture={handleFocus}
            onBlurCapture={handleBlur}
          >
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
                  isSignup
                    ? "new-password"
                    : "current-password"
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
              <button
                className="forgot-link"
                type="button"
                onClick={() =>
                  setNotice(
                    "Password reset will be available after API integration."
                  )
                }
              >
                Forgot password?
              </button>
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

            <Link to={isSignup ? "/login" : "/signup"}>
              {isSignup ? "Log in" : "Sign up"}
            </Link>
          </p>

        </section>
      </main>
    </div>
  );
}