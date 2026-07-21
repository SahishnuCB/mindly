const path = require("path");
const { spawn } = require("child_process");
const createDocument = require("../utils/createDocument");

const uploadPdf = (req, res, next) => {
    if (!req.file) {
        return res.status(400).json({
            status: "error",
            error: "No file uploaded",
        });
    }

    const document = createDocument(req.file);

    const projectRoot = path.join(__dirname, "..", "..");

    const pythonExecutable =
        process.platform === "win32"
            ? path.join(
                  projectRoot,
                  "worker",
                  ".venv",
                  "Scripts",
                  "python.exe"
              )
            : path.join(
                  projectRoot,
                  "worker",
                  ".venv",
                  "bin",
                  "python"
              );

    const extractorScript = path.join(
        projectRoot,
        "worker",
        "run_extractor.py"
    );

    const uploadedPdfPath = path.resolve(req.file.path);

    const pythonProcess = spawn(pythonExecutable, [
        extractorScript,
        uploadedPdfPath,
    ]);

    let output = "";
    let errorOutput = "";

    pythonProcess.stdout.on("data", (data) => {
        output += data.toString();
    });

    pythonProcess.stderr.on("data", (data) => {
        errorOutput += data.toString();
    });

    pythonProcess.on("error", (error) => {
        next(error);
    });

    pythonProcess.on("close", (exitCode) => {
        if (exitCode !== 0) {
            return res.status(500).json({
                status: "error",
                error: "PDF text extraction failed",
                details: errorOutput,
            });
        }

        try {
            const extractionResult = JSON.parse(output);

            return res.status(201).json({
                status: "success",
                message: "File uploaded and text extracted successfully",
                document,
                extraction: extractionResult.data,
            });
        } catch (error) {
            return res.status(500).json({
                status: "error",
                error: "Could not read the extraction result",
                details: error.message,
            });
        }
    });
};

module.exports = {
    uploadPdf,
};