const crypto = require("crypto");

const createDocument = (file) => {
    return {
        id: crypto.randomUUID(),
        originalName: file.originalname,
        storedName: file.filename,
        size: file.size,
        path: file.path,
        uploadedAt: new Date().toISOString(),
        status: "uploaded"
    };
};


module.exports = createDocument;