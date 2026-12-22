const express = require("express");

const upload = require("../config/multer");

const requireWorkspace =
    require("../middleware/requireWorkspace");

const {
    documentUploadLimiter,
} = require("../middleware/documentRateLimiter");

const {
    uploadDocument,
    listDocuments,
    getDocument,
    getDocumentExtraction,
} = require("../controllers/documentController");

const {
    createWorkspace,
    listWorkspaces,
    getWorkspace,
    updateWorkspace,
} = require("../controllers/workspaceController");

const requireAuth =
    require("../middleware/requireAuth");

const router = express.Router();


// Every workspace endpoint requires authentication.

router.use(requireAuth);


function requireJson(req, res, next) {
    if (!req.is("application/json")) {
        return res.status(415).json({
            status: "error",
            message: "Expected application/json.",
        });
    }

    next();
}


router.get("/", listWorkspaces);

router.post(
    "/",
    requireJson,
    createWorkspace,
);

router.get("/:id", getWorkspace);

router.patch(
    "/:id",
    requireJson,
    updateWorkspace,
);

router.post(
    "/:id/documents",
    documentUploadLimiter,
    requireWorkspace,
    upload.single("pdf"),
    uploadDocument,
);

router.get(
    "/:id/documents",
    requireWorkspace,
    listDocuments,
);

router.get(
    "/:id/documents/:documentId",
    requireWorkspace,
    getDocument,
);

router.get(
    "/:id/documents/:documentId/extraction",
    requireWorkspace,
    getDocumentExtraction,
);

module.exports = router;