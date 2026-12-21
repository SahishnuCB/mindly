const multer = require("multer");

function errorHandler(error, req, res, next) {
    if (res.headersSent) {
        return next(error);
    }

    if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
                status: "error",
                message: "The PDF must be smaller than 10 MB.",
            });
        }

        return res.status(400).json({
            status: "error",
            message: "Invalid file upload.",
        });
    }

    if (error.message === "Only PDF files are allowed.") {
        return res.status(400).json({
            status: "error",
            message: "Only PDF files are allowed.",
        });
    }

    const status = error.status ?? error.statusCode;

    const statusCode =
        Number.isInteger(status) && status >= 400 && status <= 599
            ? status
            : 500;

    const messages = {
        400: "Invalid request.",
        401: "Authentication required.",
        403: "Access denied.",
        404: "Resource not found.",
        409: "Request conflict.",
        413: "Request is too large.",
        415: "Unsupported media type.",
        422: "Invalid input.",
        429: "Too many requests.",
    };

    if (statusCode >= 500) {
        console.error("Internal request failure:", statusCode);
    }

    return res.status(statusCode).json({
        status: "error",
        message:
            statusCode >= 500
                ? "Internal server error."
                : messages[statusCode] || "Request failed.",
    });
}

module.exports = errorHandler;