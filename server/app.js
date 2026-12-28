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

app.get("/", (req, res) => {
    res.send("Mindly backend is running");
});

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
