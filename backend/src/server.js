const dotenv = require("dotenv");
const express = require("express");
const http = require("http");
const cors = require("cors");


const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const workspaceRoutes = require("./routes/workspaceRoutes");
const fileRoutes =
  require("./routes/fileRoutes");
const Workspace = require("./models/Workspace");
const File = require("./models/File");
const {
  startExpiredFileCleanup,
} = require("./utils/cleanupExpiredFiles");
const {
  isWorkspaceMember,
  isFileShareable,
} = require("./utils/gestureShareValidation");


dotenv.config();

const app = express();

const server = http.createServer(app);

// -------------------------
// Middleware
// -------------------------

app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);

app.use(express.json());

// -------------------------
// Database
// -------------------------

connectDB();

startExpiredFileCleanup();

// -------------------------
// Routes
// -------------------------

app.get("/", (req, res) => {
  res.json({
    message: "GestureLink backend is running",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/files", fileRoutes);

// -------------------------
// Socket.IO
// -------------------------

const { Server } = require("socket.io");

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

app.set("io", io);

// -------------------------
// Socket Authentication
// -------------------------

const jwt = require("jsonwebtoken");

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth.token;

    console.log("================================");
    console.log("SOCKET AUTH");
    console.log("Token received:", !!token);

    if (!token) {
      return next(new Error("Authentication token missing"));
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    console.log("Decoded JWT:", decoded);

    socket.userId = decoded.id;

    console.log("Socket User ID:", socket.userId);
    console.log("================================");

    next();
  } catch (error) {
    console.error("❌ Socket authentication failed");
    console.error(error.message);

    next(new Error("Invalid authentication token"));
  }
});

// -------------------------
// Socket Connection
// -------------------------

io.on("connection", (socket) => {
  console.log("🔌 Authenticated socket connected");
  console.log("Socket ID:", socket.id);
  console.log("User ID:", socket.userId);

  // -------------------------
  // Join Workspace
  // -------------------------

  socket.on("workspace:join", async ({ workspaceId }) => {
    try {
      if (!workspaceId) {
        return socket.emit("workspace:error", {
          message: "Workspace ID is required",
        });
      }

      const workspace = await Workspace.findById(workspaceId);

      if (!workspace) {
        return socket.emit("workspace:error", {
          message: "Workspace not found",
        });
      }

      // Check whether user belongs to workspace
      const isMember = workspace.members.some(
        (memberId) =>
          memberId.toString() === socket.userId.toString()
      );

      if (!isMember) {
        return socket.emit("workspace:error", {
          message: "You are not a member of this workspace",
        });
      }

      // Join Socket.IO room
      socket.join(workspaceId);
      socket.workspaceId = workspaceId;

      //get currently connected users
      const roomSockets =
        await io.in(workspaceId).fetchSockets();

      const onlineUserIds =
        roomSockets.map(
          (roomSocket) =>
            roomSocket.userId.toString()
        );

      socket.emit("workspace:presence", {
        workspaceId,
        onlineUserIds,
      });

      console.log(
        `🏠 User ${socket.userId} joined workspace ${workspaceId}`
      );

      // Confirm to current user
      socket.emit("workspace:joined", {
        workspaceId,
        userId: socket.userId,
      });

      socket.to(workspaceId).emit("user:joined", {
        userId: socket.userId,
      });

      socket.to(workspaceId).emit("user:online", {
        userId: socket.userId,
      });
    } catch (error) {
      console.error("❌ Workspace socket join error:");
      console.error(error);

      socket.emit("workspace:error", {
        message: "Unable to join workspace",
      });
    }
  });

  // -------------------------
// Leave Workspace Room
// -------------------------

socket.on("workspace:leave", ({ workspaceId }) => {

  try {

    if (!workspaceId) {
      return;
    }


    if (
      socket.workspaceId !== workspaceId
    ) {

      console.log(
        `⚠️ Socket ${socket.id} attempted to leave an invalid workspace`
      );

      return;

    }


    socket.leave(workspaceId);


    console.log(
      `👋 User ${socket.userId} left workspace ${workspaceId}`
    );


    socket.to(workspaceId).emit(
      "user:offline",
      {
        userId: socket.userId,
      }
    );


    socket.emit(
      "workspace:left",
      {
        workspaceId,
      }
    );


    socket.workspaceId = null;

  } catch (error) {

    console.error(
      "❌ Workspace socket leave error:",
      error
    );

  }

});

  // -------------------------
  // Gesture File Sharing
  // -------------------------

  socket.on(
    "gesture:file-share",
    async ({ workspaceId, fileId } = {}, ack) => {
      const respond = (payload) => {
        if (typeof ack === "function") {
          ack(payload);
        }
      };

      try {
        if (!workspaceId || !fileId) {
          return respond({
            success: false,
            message: "Workspace and file are required.",
          });
        }

        if (socket.workspaceId !== workspaceId) {
          return respond({
            success: false,
            message: "Join the workspace before sharing.",
          });
        }

        const workspace = await Workspace.findById(workspaceId);
        if (!workspace) {
          return respond({
            success: false,
            message: "Workspace not found.",
          });
        }

        if (!isWorkspaceMember(workspace, socket.userId)) {
          return respond({
            success: false,
            message: "You are not a member of this workspace.",
          });
        }

        const file = await File.findOne({
          _id: fileId,
          workspaceId,
          expiresAt: { $gt: new Date() },
        }).lean();

        if (!isFileShareable(file, workspaceId)) {
          return respond({
            success: false,
            message: "The selected file is unavailable or expired.",
          });
        }

        socket.to(workspaceId).emit("file:shared", {
          workspaceId,
          fileId: file._id.toString(),
          fileName: file.originalName,
          sharedByUserId: socket.userId.toString(),
        });

        return respond({
          success: true,
          fileId: file._id.toString(),
        });
      } catch (error) {
        console.error("Gesture file-share error:", error);
        return respond({
          success: false,
          message: "Unable to share the selected file.",
        });
      }
    }
  );

  // -------------------------
  // Disconnect
  // -------------------------

  socket.on("disconnect", () => {

  console.log(
    "❌ Socket disconnected:",
    socket.id
  );

  console.log(
    "User ID:",
    socket.userId
  );

  if (socket.workspaceId) {

    socket.to(
      socket.workspaceId
    ).emit("user:offline", {
      userId: socket.userId,
    });

    console.log(
      `⚪ User ${socket.userId} went offline from workspace ${socket.workspaceId}`
    );

  }

});
});


// -------------------------
// Start Server
// -------------------------

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});