import { useCallback, useEffect, useState } from "react";
import "./MindlyIntro.css";

let hasPlayedIntro = false;

const nodes = [
    { x: 160, y: 90, size: 12 },
    { x: 82, y: 38, size: 8 },
    { x: 225, y: 30, size: 9 },
    { x: 264, y: 106, size: 7 },
    { x: 198, y: 150, size: 8 },
    { x: 67, y: 121, size: 6 },
    { x: 123, y: 155, size: 7 },
    ];

    const connections = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [0, 5],
    [0, 6],
    [1, 5],
    [2, 3],
    [4, 6],
    ];

    function shouldPlayIntro() {
    return (
        !hasPlayedIntro &&
        !window.matchMedia(
        "(prefers-reduced-motion: reduce)"
        ).matches
    );
    }

    export default function MindlyIntro() {
    const [visible, setVisible] = useState(shouldPlayIntro);

    const finishIntro = useCallback(() => {
    hasPlayedIntro = true;
    setVisible(false);
    }, []);

    useEffect(() => {
        if (!visible) return;

        const timer = window.setTimeout(finishIntro, 3400);

        return () => window.clearTimeout(timer);
    }, [visible, finishIntro]);

    if (!visible) return null;

    return (
        <div
        className="mindly-intro"
        aria-hidden="true"
        onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) {
            finishIntro();
            }
        }}
        >
        <div className="mindly-intro-stage">

            {/* Document assembly */}

            <div className="mindly-intro-documents">
            <div className="intro-sheet intro-sheet-back" />

            <div className="intro-sheet intro-sheet-middle" />

            <div className="intro-sheet intro-sheet-front">
                <div className="intro-sheet-heading" />

                <div className="intro-sheet-lines">
                <span />
                <span />
                <span />
                <span />
                <span />
                </div>
            </div>
            </div>

            {/* Knowledge graph formation */}

            <div className="mindly-intro-graph">
            {connections.map(([from, to], index) => {
                const a = nodes[from];
                const b = nodes[to];

                const dx = b.x - a.x;
                const dy = b.y - a.y;

                return (
                <span
                    key={`${from}-${to}`}
                    className="intro-connection"
                    style={{
                    "--x": `${a.x}px`,
                    "--y": `${a.y}px`,
                    "--length": `${Math.hypot(dx, dy)}px`,
                    "--rotation": `${Math.atan2(dy, dx)}rad`,
                    "--delay": `${index * 35}ms`,
                    }}
                />
                );
            })}

            {nodes.map((node, index) => (
                <span
                key={index}
                className="intro-node"
                style={{
                    "--x": `${node.x}px`,
                    "--y": `${node.y}px`,
                    "--size": `${node.size}px`,
                    "--from-x": `${160 - node.x}px`,
                    "--from-y": `${90 - node.y}px`,
                    "--delay": `${index * 40}ms`,
                }}
                />
            ))}
            </div>

            {/* Mindly brand reveal */}

            <div className="mindly-intro-wordmark">
            <span className="brand-symbol">
                <i />
                <i />
                <i />
            </span>

            <span>mindly</span>
            </div>

        </div>
        </div>
    );
}
