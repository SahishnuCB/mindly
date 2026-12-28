import { useEffect, useRef } from "react";
import "./AuthCompanion.css";

const materials = [
    "book",
    "document",
    "flashcards",
    "notebook",
];

export default function AuthCompanion({
    target = null,
    privateField = null,
}) {
    const botRef = useRef(null);
    const faceRef = useRef(null);

    const privateMode = privateField !== null;

    // Eye tracking
    useEffect(() => {
        const bot = botRef.current;
        const face = faceRef.current;

        if (!bot || !face) return;

        const motion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        );

        let frame = 0;
        let mouseX = 0;
        let mouseY = 0;

        function resetGaze() {
            bot.style.setProperty("--look-x", "0px");
            bot.style.setProperty("--look-y", "0px");
        }

        function lookAt(x, y) {
            if (privateMode || motion.matches) return;

            const bounds = face.getBoundingClientRect();

            const dx = x - (bounds.left + bounds.width / 2);
            const dy = y - (bounds.top + bounds.height / 2);

            const distance = Math.max(Math.hypot(dx, dy), 1);
            const reach = Math.min(distance / 80, 1);

            bot.style.setProperty(
                "--look-x",
                `${(dx / distance) * 8 * reach}px`
            );

            bot.style.setProperty(
                "--look-y",
                `${(dy / distance) * 6 * reach}px`
            );
        }

        function lookAtField() {
            if (!target?.isConnected) {
                resetGaze();
                return;
            }

            const bounds = target.getBoundingClientRect();

            lookAt(
                bounds.left + bounds.width / 2,
                bounds.top + bounds.height / 2
            );
        }

        function handlePointerMove(event) {
            if (event.pointerType === "touch" || motion.matches) return;

            mouseX = event.clientX;
            mouseY = event.clientY;

            if (frame) return;

            frame = window.requestAnimationFrame(() => {
                frame = 0;
                lookAt(mouseX, mouseY);
            });
        }

        resetGaze();

        if (privateMode) return;

        lookAtField();

        window.addEventListener("pointermove", handlePointerMove, {
            passive: true,
        });

        window.addEventListener("resize", lookAtField);
        window.addEventListener("blur", resetGaze);
        motion.addEventListener("change", resetGaze);

        return () => {
            window.cancelAnimationFrame(frame);

            window.removeEventListener(
                "pointermove",
                handlePointerMove
            );

            window.removeEventListener("resize", lookAtField);
            window.removeEventListener("blur", resetGaze);
            motion.removeEventListener("change", resetGaze);
        };
    }, [target, privateMode]);

    // Mischievous attempts to separate the materials
    useEffect(() => {
        const bot = botRef.current;

        if (!bot || !privateMode) return;

        const motion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        );

        if (motion.matches) return;

        // Not every password-focus session triggers an attempt.
        if (Math.random() < 0.2) return;

        const timers = [];

        function schedule(callback, delay) {
            const timer = window.setTimeout(() => {
                if (!motion.matches) {
                    callback();
                }
            }, delay);

            timers.push(timer);
        }

        function cleanup() {
            timers.forEach((timer) => {
                window.clearTimeout(timer);
            });

            delete bot.dataset.mischief;
        }

        const delay = 3500 + Math.random() * 4500;

        schedule(() => {
            // Reach towards the study materials.
            bot.dataset.mischief = "reach";

            schedule(() => {
                // Sometimes he succeeds. Sometimes he doesn't.
                const successful = Math.random() < 0.6;

                bot.dataset.mischief = successful
                    ? "peek"
                    : "tug";

                // The materials snap back together.
                schedule(() => {
                    delete bot.dataset.mischief;
                }, 750);

            }, 350);

        }, delay);

        function handleMotionChange() {
            if (motion.matches) {
                cleanup();
            }
        }

        motion.addEventListener("change", handleMotionChange);

        return () => {
            cleanup();

            motion.removeEventListener(
                "change",
                handleMotionChange
            );
        };
    }, [privateMode, privateField]);

    return (
        <div
            ref={botRef}
            className={`auth-bot ${
                privateMode ? "auth-bot-private" : ""
            }`}
            aria-hidden="true"
        >
            <div className="auth-bot-antenna">
                <span />
            </div>

            <div className="auth-bot-head">
                <div
                    ref={faceRef}
                    className="auth-bot-screen"
                >
                    <span className="auth-bot-eye" />
                    <span className="auth-bot-eye" />
                </div>

                <span className="auth-bot-chin" />

                {/* Floating study materials */}
                <div className="auth-bot-materials">
                    {materials.map((material) => (
                        <div
                            key={material}
                            className={`auth-material auth-material-${material}`}
                        >
                            <div className="auth-material-art">
                                <span className="auth-material-mark" />

                                <span className="auth-material-line" />
                                <span className="auth-material-line" />
                                <span className="auth-material-line" />

                                <span className="auth-material-detail" />
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div className="auth-bot-neck" />

            <div className="auth-bot-body">
                <div className="auth-bot-arm auth-bot-arm-left" />

                <div className="auth-bot-chest">
                    <span className="brand-symbol">
                        <i />
                        <i />
                        <i />
                    </span>
                </div>

                <div className="auth-bot-arm auth-bot-arm-right" />
            </div>

            <div className="auth-bot-feet">
                <span />
                <span />
            </div>

            <div className="auth-bot-shadow" />
        </div>
    );
}
