const createDocument = require("../utils/createDocument");

const uploadPdf = (req, res) => {
    if (!req.file) {
        return res.status(400).json({ 
            status: 'error',
            error: 'No file uploaded'
        });
    }

    const document = createDocument(req.file);

    res.status(201).json({
        status: 'success',
        message: 'File uploaded successfully',
        document,
    });
};

module.exports = {
    uploadPdf
};