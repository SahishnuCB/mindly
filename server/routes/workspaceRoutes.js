const express = require("express");

const upload = require("../config/multer");

const requireWorkspace =
    require("../middleware/requireWorkspace");

const {
    documentUploadLimiter,
} = require("../middleware/documentRateLimiter");

const {
    getGraph,
    getConceptSources,
    getRelationshipSources,
} = require("../controllers/graphController");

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
const library = require("../controllers/libraryController");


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

router.delete("/:id", requireWorkspace, library.deleteWorkspace);

const documentPath = "/:id/documents/:documentId";
router.patch(documentPath, requireWorkspace, requireJson, library.rename);
router.delete(documentPath, requireWorkspace, library.deleteDocument);
router.post(documentPath + "/retry", requireWorkspace, documentUploadLimiter, library.retry);
router.post(documentPath + "/reprocess", requireWorkspace, documentUploadLimiter, library.reprocess);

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

router.get(
    "/:id/graph",
    requireWorkspace,
    getGraph,
);

router.get(
    "/:id/graph/concepts/:conceptId/sources",
    requireWorkspace,
    getConceptSources,
);

router.get(
    "/:id/graph/relationships/:relationshipId/sources",
    requireWorkspace,
    getRelationshipSources,
);

module.exports = router;
