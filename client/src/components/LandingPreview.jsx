import { useState } from "react";
import { pickLandingExample } from "./landingExamples";
import {
    FiFileText,
    FiGitBranch,
    FiLayers,
    FiChevronLeft,
    FiChevronRight,
    } from "react-icons/fi";
    import "./LandingPreview.css";

    const { title, concepts, flashcards } = pickLandingExample();

    const views = [
    { id: "graph", label: "Graph", icon: FiGitBranch },
    { id: "flashcards", label: "Flashcards", icon: FiLayers },
    ];

    export default function LandingPreview() {
    const [view, setView] = useState("graph");
    const [selected, setSelected] = useState("system");
    const [cardIndex, setCardIndex] = useState(0);
    const [revealed, setRevealed] = useState(false);

    const selectedConcept = concepts.find(
        (concept) => concept.id === selected
    );

    function changeCard(direction) {
        setCardIndex((current) =>
        (current + direction + flashcards.length) %
        flashcards.length
        );

        setRevealed(false);
    }

    return (
        <section
        className="landing-preview"
        id="workspace-preview"
        aria-label="Interactive example workspace"
        >
        <header className="preview-header">
            <div>
            <span className="preview-caption">
                Example workspace
            </span>

            <h2>{title}</h2>
            </div>

            <span className="preview-source-count">
            <FiFileText aria-hidden="true" />
            2 PDFs
            </span>
        </header>

        <div className="preview-toolbar">
            {views.map(({ id, label, icon: Icon }) => (
            <button
                key={id}
                type="button"
                className={view === id ? "active" : ""}
                aria-pressed={view === id}
                onClick={() => setView(id)}
            >
                <Icon aria-hidden="true" />
                {label}
            </button>
            ))}
        </div>

        {view === "graph" ? (
            <>
            <div className="preview-graph">
                {concepts.slice(1).map((concept) => {
                const dx = concept.x - 50;
                const dy = (concept.y - 50) / 1.7;

                return (
                    <span
                    key={concept.id}
                    aria-hidden="true"
                    className={`preview-edge ${
                        selected === "system" ||
                        selected === concept.id
                        ? "active"
                        : ""
                    }`}
                    style={{
                        left: "50%",
                        top: "50%",
                        width: `${Math.hypot(dx, dy)}%`,
                        transform: `rotate(${Math.atan2(
                        dy,
                        dx
                        )}rad)`,
                    }}
                    />
                );
                })}

                {concepts.map((concept) => (
                <button
                    key={concept.id}
                    type="button"
                    className={`preview-node ${
                    selected === concept.id
                        ? "selected"
                        : ""
                    } ${
                    concept.id === "system"
                        ? "central"
                        : ""
                    }`}
                    style={{
                    left: `${concept.x}%`,
                    top: `${concept.y}%`,
                    }}
                    aria-pressed={selected === concept.id}
                    onClick={() => setSelected(concept.id)}
                >
                    {concept.label}
                </button>
                ))}
            </div>

            <div
                className="preview-detail"
                aria-live="polite"
            >
                <h3>{selectedConcept.label}</h3>
                <p>{selectedConcept.description}</p>
            </div>
            </>
        ) : (
            <div className="preview-flashcards">
            <div
                className="preview-flashcard"
                aria-live="polite"
            >
                <span className="preview-caption">
                {revealed ? "Answer" : "Question"}
                </span>

                <h3>
                {revealed
                    ? flashcards[cardIndex].answer
                    : flashcards[cardIndex].question}
                </h3>

                <button
                type="button"
                className="preview-reveal"
                onClick={() => setRevealed(!revealed)}
                >
                {revealed ? "Show question" : "Reveal answer"}
                </button>
            </div>

            <div className="preview-card-controls">
                <button
                type="button"
                aria-label="Previous flashcard"
                onClick={() => changeCard(-1)}
                >
                <FiChevronLeft />
                </button>

                <span>
                {cardIndex + 1} / {flashcards.length}
                </span>

                <button
                type="button"
                aria-label="Next flashcard"
                onClick={() => changeCard(1)}
                >
                <FiChevronRight />
                </button>
            </div>
            </div>
        )}
        </section>
    );
}
