require("dotenv").config();

const app = require("./app");

const {
    initializePasswordVerification,
} = require("./utils/password");

const PORT = process.env.PORT || 5000;

async function startServer() {
    await initializePasswordVerification();

    app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
}

startServer().catch((error) => {
    console.error("Server startup failed:", error.message);
    process.exitCode = 1;
});