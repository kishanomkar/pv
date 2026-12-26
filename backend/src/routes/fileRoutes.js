const express = require("express");

const protect = require(
  "../middleware/authMiddleware"
);

const upload = require(
  "../middleware/uploadMiddleware"
);

const {
  uploadFile,
  getWorkspaceFiles,
  downloadFile,
} = require(
  "../controllers/fileController"
);


const router =
  express.Router();


// All file routes require authentication

router.use(protect);


// Upload file

router.post(
  "/upload",
  upload.single("file"),
  uploadFile
);
 

router.get("/workspace/:workspaceId", getWorkspaceFiles);
router.get("/:fileId/download", downloadFile);
 
module.exports = router;