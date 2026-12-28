import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowLeft } from "react-icons/fi";

import Network from "../components/Network";
import MindlyIntro from "../components/MindlyIntro";
import LandingHero from "../components/LandingHero";
import LandingPreview from "../components/LandingPreview";

import "./Site.css";
import "./LandingPolish.css";

export default function LandingPage() {
  const [view, setView] = useState("overview");

  const overviewRef = useRef(null);
  const exampleRef = useRef(null);
  const hasNavigated = useRef(false);

  function changeView(nextView) {
    if (nextView === view) return;

    hasNavigated.current = true;
    setView(nextView);
  }

  useEffect(() => {
    if (!hasNavigated.current) return;

    const activeView =
      view === "overview"
        ? overviewRef.current
        : exampleRef.current;

    activeView?.focus({ preventScroll: true });
  }, [view]);

  return (
    <div className="site-page landing-polish cinema-page">

      <Network />
      <MindlyIntro />

      {/* Navigation */}

      <header className="polish-header">
        <div className="polish-header-inner">

          <Link
            className="brand"
            to="/"
            aria-label="Mindly home"
            onClick={() => changeView("overview")}
          >
            <span className="brand-symbol" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>

            <span>mindly</span>
          </Link>

          <nav
            className="polish-nav"
            aria-label="Main navigation"
          >
            <Link
              className="polish-login"
              to="/login"
            >
              Log in
            </Link>

            <Link
              className="polish-signup"
              to="/signup"
            >
              Get started
            </Link>
          </nav>

        </div>
      </header>

      <main className="cinema-main">

        {/* Cinematic overview */}

        <div
          ref={overviewRef}
          className="cinema-view"
          hidden={view !== "overview"}
          tabIndex={-1}
          aria-label="Mindly overview"
        >
          <LandingHero
            onShowExample={() => changeView("example")}
          />
        </div>

        {/* Interactive workspace */}

        <section
          ref={exampleRef}
          className="cinema-view cinema-example-view"
          hidden={view !== "example"}
          tabIndex={-1}
          aria-label="Interactive Mindly example"
        >
          <div className="cinema-example-toolbar">

            <button
              type="button"
              className="cinema-back"
              onClick={() => changeView("overview")}
            >
              <FiArrowLeft aria-hidden="true" />
              Back to overview
            </button>

          </div>

          <LandingPreview />

        </section>

      </main>

    </div>
  );
}
