const imagekit = require("../config/imagekit");

const File = require("../models/File");

const Workspace = require("../models/Workspace");





// ==========================================
// UPLOAD FILE
// ==========================================

const uploadFile = async (req, res) => {

  try {

    // --------------------------------------
    // Check file
    // --------------------------------------

    if (!req.file) {

      return res.status(400).json({
        message: "No file provided",
      });

    }


    // --------------------------------------
    // Workspace ID
    // --------------------------------------

    const { workspaceId } = req.body;


    if (!workspaceId) {

      return res.status(400).json({
        message: "Workspace ID is required",
      });

    }


    // --------------------------------------
    // Find workspace
    // --------------------------------------

    const workspace =
      await Workspace.findById(workspaceId);


    if (!workspace) {

      return res.status(404).json({
        message: "Workspace not found",
      });

    }


    // --------------------------------------
    // Check membership
    // --------------------------------------

    const isMember =
      workspace.members.some(
        (memberId) =>
          memberId.toString() ===
          req.userId.toString()
      );


    if (!isMember) {

      return res.status(403).json({
        message:
          "You are not a member of this workspace",
      });

    }


    // --------------------------------------
    // Upload to ImageKit
    // --------------------------------------

    const uploadedFile =
      await imagekit.files.upload({
        file: req.file.buffer.toString("base64"),

        fileName:
          `${Date.now()}-${req.file.originalname}`,

        folder:
          `/gesturelink/${workspaceId}`,

        useUniqueFileName: true,
      });


    // --------------------------------------
    // One hour expiration
    // --------------------------------------

    const uploadedAt =
      new Date();

    const expiresAt =
      new Date(
        uploadedAt.getTime() +
        60 * 60 * 1000
      );


    // --------------------------------------
    // Save metadata
    // --------------------------------------

    const file =
      await File.create({

        workspaceId,

        senderId:
          req.userId,

        originalName:
          req.file.originalname,

        fileName:
          uploadedFile.name,

        fileType:
          req.file.mimetype,

        fileSize:
          req.file.size,

        imageKitFileId:
          uploadedFile.fileId,

        imageKitUrl:
          uploadedFile.url,

        uploadedAt,

        expiresAt,

      });

      // Notify all members of this workspace
      const io = req.app.get("io");

      io?.to(workspaceId.toString()).emit("file:available", {
        workspaceId: workspaceId.toString(),
        file: {
          id: file._id.toString(),
          originalName: file.originalName,
          fileType: file.fileType,
          fileSize: file.fileSize,
          uploadedAt: file.uploadedAt,
          expiresAt: file.expiresAt,
          senderId: file.senderId.toString(),
        },
      });


    // --------------------------------------
    // Response
    // --------------------------------------

    return res.status(201).json({

      message:
        "File uploaded successfully",

      file: {

        id:
          file._id,

        originalName:
          file.originalName,

        fileType:
          file.fileType,

        fileSize:
          file.fileSize,

        imageKitUrl:
          file.imageKitUrl,

        uploadedAt:
          file.uploadedAt,

        expiresAt:
          file.expiresAt,

      },

    });

  } catch (error) {

    console.error(
      "================================"
    );

    console.error(
      "UPLOAD FILE ERROR"
    );

    console.error(error);

    console.error(
      "================================"
    );


    return res.status(500).json({

      message:
        "Server error while uploading file",

      error:
        error.message,

    });

  }

};


const getWorkspaceFiles = async (req, res) => {
  try {
    const { workspaceId } = req.params;

    const workspace = await Workspace.findById(workspaceId);

    if (!workspace) {
      return res.status(404).json({
        message: "Workspace not found.",
      });
    }

    const isMember = workspace.members.some(
      (memberId) => memberId.toString() === req.userId.toString()
    );

    if (!isMember) {
      return res.status(403).json({
        message: "You are not a member of this workspace.",
      });
    }

    const files = await File.find({
      workspaceId,
      expiresAt: { $gt: new Date() },
    })
      .sort({ uploadedAt: -1 })
      .lean();

    return res.status(200).json({
      message: "Workspace files fetched successfully.",
      files: files.map((file) => ({
        id: file._id.toString(),
        originalName: file.originalName,
        fileType: file.fileType,
        fileSize: file.fileSize,
        imageKitUrl: file.imageKitUrl,
        uploadedAt: file.uploadedAt,
        expiresAt: file.expiresAt,
        senderId: file.senderId.toString(),
      })),
    });
  } catch (error) {
    console.error("Get workspace files error:", error);

    return res.status(500).json({
      message: "Failed to fetch workspace files.",
    });
  }
};



const downloadFile = async (req, res) => {
  try {
    const { fileId } = req.params;

    if (!require("mongoose").Types.ObjectId.isValid(fileId)) {
      return res.status(400).json({ message: "Invalid file ID." });
    }

    const file = await File.findById(fileId);

    if (!file) {
      return res.status(404).json({ message: "File not found." });
    }

    if (file.expiresAt <= new Date()) {
      return res.status(410).json({ message: "This file has expired." });
    }

    const workspace = await Workspace.findById(file.workspaceId);

    if (!workspace) {
      return res.status(404).json({ message: "Workspace not found." });
    }

    const isMember = workspace.members.some(
      (memberId) => memberId.toString() === req.userId.toString()
    );

    if (!isMember) {
      return res.status(403).json({
        message: "You are not a member of this workspace.",
      });
    }

    const upstream = await fetch(file.imageKitUrl);

    if (!upstream.ok) {
      return res.status(502).json({
        message: "Could not retrieve the stored file.",
      });
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    const safeName = file.originalName.replace(/["\r\n]/g, "_");

    res.setHeader(
      "Content-Type",
      file.fileType || "application/octet-stream"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(file.originalName)}`
    );
    res.setHeader("Content-Length", buffer.length);

    return res.status(200).send(buffer);
  } catch (error) {
    console.error("Download file error:", error);
    return res.status(500).json({
      message: "Failed to download file.",
    });
  }
};




module.exports = {
  uploadFile,
  getWorkspaceFiles,
  downloadFile,
};