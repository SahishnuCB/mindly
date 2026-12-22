const fs = require("node:fs/promises");
const { createHash } = require("node:crypto");

const {
    getDocumentPath,
} = require("../config/documentStorage");


const MAX_PDF_SIZE = 10 * 1024 * 1024;
const READ_BUFFER_SIZE = 64 * 1024;


class PdfValidationError extends Error {
    constructor(message, status = 400) {
        super(message);

        this.name = "PdfValidationError";
        this.status = status;
    }
}


async function inspectPdf(storageKey) {
    const filePath = getDocumentPath(storageKey);

    const file = await fs.open(filePath, "r");

    try {
        const stats = await file.stat();

        if (!stats.isFile() || stats.size === 0) {
            throw new PdfValidationError(
                "The uploaded file is empty or invalid."
            );
        }

        if (stats.size > MAX_PDF_SIZE) {
            throw new PdfValidationError(
                "The PDF must be smaller than 10 MB.",
                413,
            );
        }

        // Verify the expected PDF header.

        const header = Buffer.alloc(5);

        const headerResult = await file.read(
            header,
            0,
            header.length,
            0,
        );

        if (
            headerResult.bytesRead !== header.length ||
            header.toString("ascii") !== "%PDF-"
        ) {
            throw new PdfValidationError(
                "The uploaded file does not have a valid PDF header."
            );
        }

        // Calculate the fingerprint without reading
        // the entire document into memory at once.

        const hash = createHash("sha256");

        const buffer = Buffer.alloc(
            READ_BUFFER_SIZE
        );

        let position = 0;

        while (true) {
            const { bytesRead } = await file.read(
                buffer,
                0,
                buffer.length,
                position,
            );

            if (bytesRead === 0) {
                break;
            }

            position += bytesRead;

            if (position > MAX_PDF_SIZE) {
                throw new PdfValidationError(
                    "The PDF must be smaller than 10 MB.",
                    413,
                );
            }

            hash.update(
                buffer.subarray(0, bytesRead)
            );
        }

        if (position !== stats.size) {
            throw new PdfValidationError(
                "The uploaded file changed during validation."
            );
        }

        return {
            sizeBytes: position,
            contentHash: hash.digest(),
        };

    } finally {
        await file.close();
    }
}


module.exports = {
    inspectPdf,
    PdfValidationError,
};