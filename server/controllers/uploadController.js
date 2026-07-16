const uploadPdf = (req, res) => {
    if (!req.file) {
        return res.status(400).json({ 
            status: 'error',
            error: 'No file uploaded'
        });
    }

    res.status(201).json({
        status: 'success',
        message: 'File uploaded successfully',
        file: {
            originalName: req.file.originalname,
            storedName: req.file.filename,
            size: req.file.size,
            path: req.file.path
        }
    });
};

module.exports = {
    uploadPdf
};