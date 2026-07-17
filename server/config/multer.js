const multer = require("multer");
const path = require("path");
const fs = require("fs");

const uploadDirectory = path.join(__dirname, "..", "uploads");

if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, { recursive: true });
}

const storage = multer.diskStorage({
    destination(req, file, callback) {
        callback(null, uploadDirectory);
    },

    filename(req, file, callback) {
        const safeOriginalName = file.originalname
        .replace(/[^a-zA-Z0-9._-]/g, "_");

        const uniqueName = `${Date.now()}-${safeOriginalName}`;

        callback(null, uniqueName);
    },
});

function fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    const isPdfMimeType = file.mimetype === "application/pdf";

    if (extension === ".pdf" && isPdfMimeType) {
        callback(null, true);
        return;
    }

    callback(new Error("Only PDF files are allowed."));
}

    const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024,
    },
});

module.exports = upload;