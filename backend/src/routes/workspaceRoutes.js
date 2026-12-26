const express = require("express");

const protect = require(
  "../middleware/authMiddleware"
);

const {
  createWorkspace,
  joinWorkspace,
  getWorkspace,
  leaveWorkspace,
  getMyWorkspaces,
} = require(
  "../controllers/workspaceController"
);

const router = express.Router();


// All workspace routes require login
router.use(protect);


// Create
router.post(
  "/",
  createWorkspace
);


// Join
router.post(
  "/join",
  joinWorkspace
);


// IMPORTANT: /my BEFORE /:id
router.get(
  "/my",
  getMyWorkspaces
);


// Get workspace
router.get(
  "/:id",
  getWorkspace
);


// Leave workspace
router.post(
  "/:id/leave",
  leaveWorkspace
);


module.exports = router;