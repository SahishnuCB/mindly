const express = require("express");
const cors = require("cors");

const cookieParser = require("cookie-parser");
const { frontendOrigin } = require("./config/frontend");

const healthRoutes = require("./routes/healthRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const authRoutes = require("./routes/authRoutes");
const workspaceRoutes = require("./routes/workspaceRoutes");
const notFound = require("./middleware/notFound");
const requireTrustedOrigin = require("./middleware/requireTrustedOrigin");
const errorHandler = require("./middleware/errorHandler");

const app = express();

app.disable("x-powered-by");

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
app.use("/api/upload", uploadRoutes);
app.use("/api/auth", requireTrustedOrigin, authRoutes);
app.use(
    "/api/workspaces",
    requireTrustedOrigin,
    workspaceRoutes,
);
app.use(notFound);
app.use(errorHandler);

module.exports = app;