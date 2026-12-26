const { execFile, spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");

const CV_SERVICE_URL = "http://127.0.0.1:8001";
const CAMERA_REQUEST_ORIGIN = "http://localhost:5173";
const INITIAL_STATE = Object.freeze({
  gesture: "NO HAND",
  status: "starting",
  error: null,
});
const CONNECTION_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
]);

const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const isConnectionError = (error) => {
  const code = error?.cause?.code || error?.code;
  return CONNECTION_ERROR_CODES.has(code);
};

class CvAgent {
  constructor({
    isPackaged,
    resourcesPath,
    servicePath,
    pythonExecutable = "python",
    onStateChange = () => {},
  }) {
    this.isPackaged = isPackaged;
    this.resourcesPath = resourcesPath;
    this.servicePath = servicePath;
    this.pythonExecutable = pythonExecutable;
    this.onStateChange = onStateChange;
    this.state = { ...INITIAL_STATE };
    this.process = null;
    this.startPromise = null;
    this.pollTimer = null;
    this.activeSessions = new Map();
    this.pendingStarts = new Map();
    this.shuttingDown = false;
  }

  get hasManagedProcess() {
    return this.process !== null && this.process.exitCode === null;
  }

  get needsShutdown() {
    return this.hasManagedProcess ||
      this.startPromise !== null ||
      this.activeSessions.size > 0 ||
      this.pendingStarts.size > 0;
  }

  publishState(state) {
    const nextState = {
      gesture: typeof state.gesture === "string"
        ? state.gesture
        : "NO HAND",
      status: typeof state.status === "string"
        ? state.status
        : "offline",
      error: typeof state.error === "string" && state.error
        ? state.error
        : null,
    };

    if (
      nextState.gesture === this.state.gesture &&
      nextState.status === this.state.status &&
      nextState.error === this.state.error
    ) {
      return;
    }

    this.state = nextState;
    this.onStateChange({ ...nextState });
  }

  async readJson(endpoint, options = {}) {
    const response = await fetch(`${CV_SERVICE_URL}${endpoint}`, {
      ...options,
      signal: AbortSignal.timeout(2000),
    });

    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error(
        `The local camera agent returned invalid JSON for ${endpoint}.`,
        { cause: error }
      );
    }

    if (!response.ok) {
      throw new Error(
        data.error || `The local camera agent returned HTTP ${response.status}.`
      );
    }

    return data;
  }

  validateState(data) {
    if (
      !data ||
      typeof data.status !== "string" ||
      typeof data.gesture !== "string"
    ) {
      throw new Error(
        "Port 8001 is responding, but it is not a GestureLink camera agent."
      );
    }

    return {
      gesture: data.gesture,
      status: data.status,
      error: data.error || null,
    };
  }

  async readHealth() {
    return this.validateState(await this.readJson("/health"));
  }

  async probeHealth() {
    try {
      return await this.readHealth();
    } catch (error) {
      if (isConnectionError(error)) {
        return null;
      }
      throw error;
    }
  }

  async processCommand() {
    if (this.isPackaged) {
      const executablePath = path.join(
        this.resourcesPath,
        "cv-service",
        "gesturelink-cv.exe"
      );
      await fs.access(executablePath);

      return {
        command: executablePath,
        args: ["--headless"],
        cwd: path.dirname(executablePath),
      };
    }

    const scriptPath = path.join(this.servicePath, "camera.py");
    await fs.access(scriptPath);

    return {
      command: this.pythonExecutable,
      args: [scriptPath, "--headless"],
      cwd: this.servicePath,
    };
  }

  async ensureRunning() {
    if (this.shuttingDown) {
      throw new Error("The local camera agent is shutting down.");
    }

    if (this.startPromise) {
      return this.startPromise;
    }

    this.startPromise = this.startAgent();
    try {
      return await this.startPromise;
    } catch (error) {
      this.publishState({
        gesture: "NO HAND",
        status: "offline",
        error: error.message,
      });
      throw error;
    } finally {
      this.startPromise = null;
    }
  }

  async startAgent() {
    const existingState = await this.probeHealth();
    if (existingState) {
      this.publishState(existingState);
      return existingState;
    }

    if (this.shuttingDown) {
      throw new Error("The local camera agent is shutting down.");
    }

    const { command, args, cwd } = await this.processCommand();
    if (this.shuttingDown) {
      throw new Error("The local camera agent is shutting down.");
    }

    this.publishState({
      gesture: "NO HAND",
      status: "starting",
      error: null,
    });

    const child = spawn(command, args, {
      cwd,
      env: {
        ...process.env,
        PYTHONUNBUFFERED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    this.process = child;
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (text) => {
      console.log(`[GestureLink CV] ${text.trimEnd()}`);
    });
    child.stderr.on("data", (text) => {
      console.error(`[GestureLink CV] ${text.trimEnd()}`);
    });
    child.on("error", (error) => {
      console.error("Could not launch the GestureLink camera agent:", error);
      if (this.process === child && !this.shuttingDown) {
        this.publishState({
          gesture: "NO HAND",
          status: "offline",
          error: `Could not launch the local camera agent: ${error.message}`,
        });
      }
    });
    child.on("exit", (code, signal) => {
      if (this.process !== child) {
        return;
      }

      this.process = null;
      if (!this.shuttingDown) {
        this.publishState({
          gesture: "NO HAND",
          status: "offline",
          error: `The local camera agent exited (code ${code ?? "unknown"}${signal ? `, signal ${signal}` : ""}).`,
        });
      }
    });

    try {
      await new Promise((resolve, reject) => {
        child.once("spawn", resolve);
        child.once("error", reject);
      });

      const state = await this.waitForHealth(child);
      this.publishState(state);
      return state;
    } catch (error) {
      await this.terminateProcess(child);
      throw new Error(
        `Could not start the local camera agent: ${error.message}`,
        { cause: error }
      );
    }
  }

  async waitForHealth(child) {
    const deadline = Date.now() + 45000;
    let lastConnectionError;

    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(
          `The local camera agent exited with code ${child.exitCode} before becoming ready.`
        );
      }

      try {
        return await this.readHealth();
      } catch (error) {
        if (!isConnectionError(error)) {
          throw error;
        }
        lastConnectionError = error;
      }

      await delay(250);
    }

    throw new Error(
      `Timed out waiting for the local camera agent to become ready${lastConnectionError ? `: ${lastConnectionError.message}` : "."}`
    );
  }

  async startCamera(workspaceId, sessionId) {
    this.validateSession(workspaceId, sessionId);
    await this.ensureRunning();
    if (this.shuttingDown) {
      throw new Error("The local camera agent is shutting down.");
    }

    this.activeSessions.set(sessionId, workspaceId);
    const startRequest = this.readJson("/camera/start", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: CAMERA_REQUEST_ORIGIN,
      },
      body: JSON.stringify({ workspaceId, sessionId }),
    });
    this.pendingStarts.set(sessionId, startRequest);

    try {
      return await startRequest;
    } catch (error) {
      if (this.activeSessions.get(sessionId) === workspaceId) {
        this.activeSessions.delete(sessionId);
      }
      throw error;
    } finally {
      this.pendingStarts.delete(sessionId);
    }
  }

  async stopCamera(workspaceId, sessionId) {
    this.validateSession(workspaceId, sessionId);

    const result = await this.readJson("/camera/stop", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: CAMERA_REQUEST_ORIGIN,
      },
      body: JSON.stringify({ workspaceId, sessionId }),
    });

    if (this.activeSessions.get(sessionId) === workspaceId) {
      this.activeSessions.delete(sessionId);
    }
    return result;
  }

  validateSession(workspaceId, sessionId) {
    if (
      typeof workspaceId !== "string" ||
      !workspaceId.trim() ||
      typeof sessionId !== "string" ||
      !sessionId.trim()
    ) {
      throw new Error("Workspace ID and session ID are required.");
    }
  }

  getGestureState() {
    return { ...this.state };
  }

  async pollState() {
    try {
      this.publishState(
        this.validateState(await this.readJson("/gesture"))
      );
    } catch (error) {
      this.publishState({
        gesture: "NO HAND",
        status: this.hasManagedProcess ? "starting" : "offline",
        error: error.message,
      });
    }
  }

  startPolling() {
    if (this.pollTimer) {
      return;
    }

    void this.pollState();
    this.pollTimer = setInterval(() => {
      void this.pollState();
    }, 500);
  }

  stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async terminateProcess(child) {
    if (this.process === child) {
      this.process = null;
    }

    if (child.exitCode !== null) {
      return;
    }

    if (process.platform === "win32" && child.pid) {
      await new Promise((resolve) => {
        execFile(
          "taskkill",
          ["/PID", String(child.pid), "/T", "/F"],
          (error) => {
            if (error && child.exitCode === null) {
              console.error("Could not stop the camera agent process tree:", error);
              child.kill();
            }
            resolve();
          }
        );
      });
    } else {
      child.kill("SIGTERM");
    }

    if (child.exitCode === null) {
      await Promise.race([
        new Promise((resolve) => child.once("exit", resolve)),
        delay(3000),
      ]);
    }

    if (child.exitCode === null && process.platform !== "win32") {
      child.kill("SIGKILL");
    }
  }

  async shutdown() {
    this.shuttingDown = true;
    this.stopPolling();

    await Promise.all(
      Array.from(this.pendingStarts.values(), async (startRequest) => {
        try {
          await startRequest;
        } catch (error) {
          console.error(
            "Could not finish a pending camera start request:",
            error.message
          );
        }
      })
    );

    const sessionStops = Array.from(
      this.activeSessions,
      async ([sessionId, workspaceId]) => {
        try {
          await this.stopCamera(workspaceId, sessionId);
        } catch (error) {
          console.error(
            `Could not stop camera session ${sessionId}:`,
            error.message
          );
        }
      }
    );
    await Promise.all(sessionStops);

    if (this.process) {
      await this.terminateProcess(this.process);
    }
  }
}

module.exports = { CvAgent };
