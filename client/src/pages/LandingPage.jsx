
import "./Site.css";
import Network from "../components/Network";

const features = [
  {
    icon: "▤",
    title: "Multiple PDFs",
    description: "Bring your study materials together.",
  },
  {
    icon: "⌘",
    title: "Concept graphs",
    description: "See how important ideas connect.",
  },
  {
    icon: "▢",
    title: "Flashcards",
    description: "Review key concepts as you learn.",
  },
];

export default function LandingPage() {
  return (
    <div className="site-page landing-page">
      <Network />

      <header className="site-header landing-header">
        <a className="brand" href="/">
          <span className="brand-symbol">
            <i /><i /><i />
          </span>
          <span>mindly</span>
        </a>

        <nav className="landing-nav">
          <a href="/login">Log in</a>
          <a href="/signup" className="nav-get-started">
            Get started <span>↗</span>
          </a>
        </nav>
      </header>

      <main className="landing-main">
        <section className="hero-copy">
          <p className="eyebrow">
            THINK CLEARER. CONNECT IDEAS.
          </p>

          <h1>
            Turn what you read
            <br />
            into what you <span>know.</span>
          </h1>

          <p className="hero-description">
            Transform your PDFs into connected concepts and flashcards.
            <br className="desktop-break" />
            Learn with clarity, one idea at a time.
          </p>

          <a className="hero-text-link" href="/signup">
            Get started <span>→</span>
          </a>
        </section>

        <section className="feature-row">
          {features.map((feature) => (
            <article className="feature-item" key={feature.title}>
              <span className="feature-icon">{feature.icon}</span>

              <div>
                <h2>{feature.title}</h2>
                <p>{feature.description}</p>
              </div>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}

