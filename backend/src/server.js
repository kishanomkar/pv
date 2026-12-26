const dotenv = require("dotenv");
dotenv.config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");

const connectDB = require("./config/db");
const {
  createCorsOrigin,
  parseClientOrigins,
} = require("./config/clientOrigins");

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

const PORT = Number(process.env.PORT || 5000);
const CLIENT_ORIGINS = parseClientOrigins();
const corsOrigin = createCorsOrigin(CLIENT_ORIGINS);

const app = express();

const server = http.createServer(app);

// -------------------------
// Middleware
// -------------------------

app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);

app.use(express.json());

// -------------------------
// Routes
// -------------------------

app.get("/health/live", (_req, res) => {
  res.json({ status: "live" });
});

app.get("/health/ready", (_req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({
    status: databaseReady ? "ready" : "not_ready",
    database: databaseReady ? "connected" : "disconnected",
  });
});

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
    origin: corsOrigin,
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

let cleanupTask = null;

const startServer = async () => {
  if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
    throw new Error(`Invalid PORT value: ${process.env.PORT}`);
  }

  await connectDB();
  cleanupTask = startExpiredFileCleanup();

  await new Promise((resolve, reject) => {
    const onError = (error) => {
      server.removeListener("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.removeListener("error", onError);
      resolve();
    };

    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(PORT, () => {
      console.log(`GestureLink backend is ready on port ${PORT}`);
    });
  });

  return server;
};

const stopServer = async () => {
  if (cleanupTask) {
    cleanupTask.stop();
    cleanupTask = null;
  }

  if (server.listening) {
    await new Promise((resolve) => {
      io.close(resolve);
    });
  }

  await mongoose.disconnect();
};

if (require.main === module) {
  const shutdown = (signal) => {
    console.log(`Received ${signal}; shutting down GestureLink backend.`);
    stopServer().catch((error) => {
      console.error("Backend shutdown failed:", error);
      process.exitCode = 1;
    });
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));

  startServer().catch(async (error) => {
    console.error("Backend startup failed:", error);
    try {
      await stopServer();
    } catch (shutdownError) {
      console.error("Backend cleanup after startup failure failed:", shutdownError);
    }
    process.exitCode = 1;
  });
}

module.exports = {
  app,
  CLIENT_ORIGINS,
  io,
  server,
  startServer,
  stopServer,
};