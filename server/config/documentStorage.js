const path = require("node:path");
const fs = require("node:fs");
const fsPromises = require("node:fs/promises");

const configuredDirectory = process.env.DOCUMENT_STORAGE_DIR;
if (configuredDirectory && !path.isAbsolute(configuredDirectory)) {
    throw new Error("DOCUMENT_STORAGE_DIR must be absolute.");
}
const documentStorageDirectory = configuredDirectory || path.resolve(
    __dirname,
    "..",
    "storage",
    "documents",
);

if (process.env.NODE_ENV === "production" && (!configuredDirectory ||
    !fs.statSync(configuredDirectory, { throwIfNoEntry: false })?.isDirectory())) {
    throw new Error("Production requires a mounted document directory.");
}
if (!configuredDirectory) fs.mkdirSync(documentStorageDirectory, {
    recursive: true,
    mode: 0o700,
});


const STORAGE_KEY_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;


function getDocumentPath(storageKey) {
    if (
        typeof storageKey !== "string" ||
        !STORAGE_KEY_PATTERN.test(storageKey)
    ) {
        throw new Error("Invalid document storage key.");
    }

    return path.join(
        documentStorageDirectory,
        `${storageKey}.pdf`,
    );
}


async function removeDocumentFile(storageKey) {
    const filePath = getDocumentPath(storageKey);

    try {
        await fsPromises.unlink(filePath);

    } catch (error) {
        if (error.code !== "ENOENT") {
            throw error;
        }
    }
}


module.exports = {
    documentStorageDirectory,
    getDocumentPath,
    removeDocumentFile,
};
