require("./utils/mailToken").mailKey();
require("./services/emailService");
require("./config/production").validateProduction(process.env);
const express = require("express");
const cors = require("cors");

const cookieParser = require("cookie-parser");
const { frontendOrigin } = require("./config/frontend");

const healthRoutes = require("./routes/healthRoutes");
const authRoutes = require("./routes/authRoutes");
const workspaceRoutes = require("./routes/workspaceRoutes");
const notFound = require("./middleware/notFound");
const requireTrustedOrigin = require("./middleware/requireTrustedOrigin");
const errorHandler = require("./middleware/errorHandler");

const app = express();

app.disable("x-powered-by");

const { configureProxy, productionHeaders } = require("./middleware/production");
configureProxy(app, process.env.TRUSTED_PROXY_IP);
if (process.env.NODE_ENV === "production") app.use(productionHeaders);

app.use(
    cors({
        origin: (origin, callback) => {
            callback(null, origin === frontendOrigin);
        },
        credentials: true,
    })
);

app.use(express.json({ limit: "16kb" }));
app.use(cookieParser());

if (process.env.SERVE_CLIENT === "true") {
    const path = require("node:path");
    const dist = path.resolve(__dirname, "../client/dist");
    const index = path.join(dist, "index.html");
    require("node:fs").accessSync(index);
    app.get(["/", "/workspaces", "/workspaces/:id", "/workspaces/:id/graph",
        "/login", "/signup", "/check-email", "/forgot-password", "/verify-email", "/reset-password"], (_req, res) => {
        res.set("Cache-Control", "no-cache");
        res.sendFile(index);
    });
    app.use("/assets", express.static(path.join(dist, "assets"), {
        immutable: true, maxAge: "1y", index: false,
    }));
    app.get("/favicon.svg", (_req, res) => res.sendFile(path.join(dist, "favicon.svg")));
} else {
    app.get("/", (_req, res) => res.send("Mindly backend is running"));
}

app.use("/api/health", healthRoutes);
app.use("/api/auth", requireTrustedOrigin, authRoutes);
app.use(
    "/api/workspaces",
    requireTrustedOrigin,
    workspaceRoutes,
);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
