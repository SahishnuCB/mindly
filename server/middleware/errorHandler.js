const multer = require("multer");

function errorHandler(error, req, res, next) {
    console.error(error);

    if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
            status: "error",
            message: "The PDF must be smaller than 10 MB.",
        });
        }

        return res.status(400).json({
        status: "error",
        message: error.message,
        });
    }

    if (error.message === "Only PDF files are allowed.") {
        return res.status(400).json({
        status: "error",
        message: error.message,
        });
    }

    return res.status(error.status || 500).json({
        status: "error",
        message: error.message || "Internal server error.",
    });
}

module.exports = errorHandler;