import { Link } from "react-router-dom";
import { FiArrowRight } from "react-icons/fi";
import "./LandingHero.css";

const nodes = [
    { x: 300, y: 190, size: 15 },
    { x: 235, y: 88, size: 9 },
    { x: 394, y: 104, size: 11 },
    { x: 449, y: 211, size: 8 },
    { x: 361, y: 305, size: 10 },
    { x: 208, y: 285, size: 7 },
    { x: 465, y: 321, size: 5 },
];

const edges = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [0, 5],
    [1, 2],
    [2, 3],
    [3, 6],
    [4, 6],
    [4, 5],
];

export default function LandingHero({ onShowExample }) {
    return (
        <section className="cinema-hero">

        <div className="cinema-hero-inner">

            <div className="cinema-copy">
            <h1>
                Your notes.
                <span>Connected.</span>
            </h1>

            <p>
                Transform your study materials into connected
                knowledge. Discover how ideas relate, explore
                important concepts, and make learning stick.
            </p>

            <Link
                to="/signup"
                className="cinema-primary"
            >
                Create your workspace
                <FiArrowRight aria-hidden="true" />
            </Link>
            </div>

            {/* Original document-to-knowledge illustration */}

            <div className="cinema-art" aria-hidden="true">

            <div className="cinema-paper-stack">
                <div className="cinema-paper cinema-paper-back" />
                <div className="cinema-paper cinema-paper-middle" />

                <div className="cinema-paper cinema-paper-front">
                <span className="cinema-paper-title" />

                {Array.from({ length: 7 }, (_, index) => (
                    <span
                    className="cinema-paper-line"
                    key={index}
                    />
                ))}
                </div>
            </div>

            <div className="cinema-source-connection" />

            {edges.map(([from, to], index) => {
                const a = nodes[from];
                const b = nodes[to];

                const dx = b.x - a.x;
                const dy = b.y - a.y;

                return (
                <span
                    className="cinema-edge"
                    key={`${from}-${to}`}
                    style={{
                    "--x": `${(a.x / 520) * 100}%`,
                    "--y": `${(a.y / 390) * 100}%`,
                    "--length": `${Math.hypot(dx, dy) / 520 * 100}%`,
                    "--rotation": `${Math.atan2(dy, dx)}rad`,
                    "--delay": `${index * 60}ms`,
                    }}
                />
                );
            })}

            {nodes.map((node, index) => (
                <span
                className="cinema-node"
                key={index}
                style={{
                    "--x": `${(node.x / 520) * 100}%`,
                    "--y": `${(node.y / 390) * 100}%`,
                    "--size": `${node.size}px`,
                    "--delay": `${index * 70}ms`,
                }}
                />
            ))}

            </div>

        </div>

        <button
            type="button"
            className="cinema-explore"
            onClick={onShowExample}
            >
            Explore the example
            <FiArrowRight aria-hidden="true" />
        </button>

        </section>
    );
}
