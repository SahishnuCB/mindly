require("dotenv").config();

const app = require("./app");

const {
    initializePasswordVerification,
} = require("./utils/password");

const PORT = process.env.PORT || 5000;

async function startServer() {
    await initializePasswordVerification();

    const server = app.listen(PORT, process.env.BIND_HOST, () => {
        console.log(`Server is running on port ${PORT}`);
    });
    const stopMailer = require("./services/mailDelivery").startMailer(require("./config/database"));
    const { pruneWindows } = require("./services/rateLimitStore");
    const cleanup = setInterval(() => {
        pruneWindows().catch(() => console.error("Rate limit cleanup failed."));
    }, 30000);
    cleanup.unref();
    let draining = false;
    function shutdown() {
        if (draining) return;
        draining = true;
        clearInterval(cleanup);
        const timer = setTimeout(() => process.exit(1), 30000);
        timer.unref();
        const drained = stopMailer();
        server.close(async () => {
            await drained;
            await require("./config/database").end();
            clearTimeout(timer);
        });
    }
    process.once("SIGTERM", shutdown);
    process.once("SIGINT", shutdown);
}

startServer().catch((error) => {
    console.error("Server startup failed:", error.message);
    process.exitCode = 1;
});
