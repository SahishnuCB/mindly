const multer = require("multer");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const {
    documentStorageDirectory,
} = require("./documentStorage");


const MAX_PDF_SIZE = 10 * 1024 * 1024;


const storage = multer.diskStorage({
    destination(req, file, callback) {
        callback(null, documentStorageDirectory);
    },

    filename(req, file, callback) {
        callback(
            null,
            `${randomUUID()}.pdf`,
        );
    },
});


function fileFilter(req, file, callback) {
    const originalName = file.originalname.trim();

    const extension = path.extname(
        originalName
    ).toLowerCase();

    const isPdfMimeType =
        file.mimetype === "application/pdf";

    if (
        originalName.length === 0 ||
        originalName.length > 255 ||
        /[\u0000-\u001f\u007f]/.test(originalName)
    ) {
        const error = new Error(
            "Invalid document filename."
        );

        error.status = 400;

        return callback(error);
    }

    if (
        extension !== ".pdf" ||
        !isPdfMimeType
    ) {
        return callback(
            new Error("Only PDF files are allowed.")
        );
    }

    return callback(null, true);
}


const upload = multer({
    storage,
    fileFilter,

    limits: {
        fileSize: MAX_PDF_SIZE,
        files: 1,
        fields: 0,
        parts: 2,
        fieldNameSize: 64,
        headerPairs: 64,
    },
});


module.exports = upload;