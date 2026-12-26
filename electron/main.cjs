const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { CvAgent } = require("./cvAgent.cjs");
const {
  app,
  BrowserWindow,
  ipcMain,
  net,
  protocol,
  shell,
} = require("electron");

const DEV_SERVER_URL = "http://localhost:5173";
const DEFAULT_API_URL = "http://localhost:5000/api";
const useBuiltUi = app.isPackaged || process.argv.includes("--built-ui");
const frontendDistPath = path.resolve(__dirname, "../frontend/dist");
let mainWindow;
let quitAfterAgentShutdown = false;

const cvAgent = new CvAgent({
  isPackaged: app.isPackaged,
  resourcesPath: process.resourcesPath,
  servicePath: path.resolve(__dirname, "../cv-service"),
  pythonExecutable: process.env.GESTURELINK_PYTHON || "python",
  onStateChange: (state) => {
    if (mainWindow && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send("cv:gesture-update", state);
    }
  },
});

if (useBuiltUi) {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "app",
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
      },
    },
  ]);
}

const readMetaContent = (html, name) => {
  const pattern = new RegExp(
    `<meta\\s+name="${name}"\\s+content="([^"]*)"`,
    "i"
  );
  return html.match(pattern)?.[1] || "";
};

const resolveBuiltUiUrl = (html, name, fallback) => {
  const configuredValue = readMetaContent(html, name);
  const rawUrlValue = configuredValue && !configuredValue.startsWith("%")
    ? configuredValue
    : fallback;
  const urlValue = /^[A-Za-z][A-Za-z\d+.-]*:\/\//.test(rawUrlValue)
    ? rawUrlValue
    : `https://${rawUrlValue}`;
  const url = new URL(urlValue);

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error(`Invalid ${name} URL in the desktop renderer build.`);
  }

  if (app.isPackaged && url.protocol !== "https:") {
    throw new Error(
      `Packaged desktop builds require HTTPS for ${name}.`
    );
  }

  return url;
};

const createDesktopContentSecurityPolicy = (apiUrl) => {
  const webSocketUrl = new URL(apiUrl);
  webSocketUrl.protocol = apiUrl.protocol === "https:" ? "wss:" : "ws:";

  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${apiUrl.origin} ${webSocketUrl.origin}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
};

const registerBuiltUiProtocol = async () => {
  const htmlPath = path.join(frontendDistPath, "index.html");
  const html = await fs.readFile(htmlPath, "utf8");
  const apiUrl = resolveBuiltUiUrl(
    html,
    "gesturelink-api-url",
    DEFAULT_API_URL
  );
  const desktopContentSecurityPolicy = createDesktopContentSecurityPolicy(
    apiUrl
  );

  await protocol.handle("app", async (request) => {
    const requestUrl = new URL(request.url);
    let requestedPath;

    try {
      requestedPath = decodeURIComponent(requestUrl.pathname);
    } catch {
      return new Response("Invalid path", { status: 400 });
    }

    const relativePath = requestedPath === "/"
      ? "index.html"
      : requestedPath.slice(1);
    let filePath = path.resolve(frontendDistPath, relativePath);
    const distPrefix = `${frontendDistPath}${path.sep}`;

    if (
      filePath !== frontendDistPath &&
      !filePath.startsWith(distPrefix)
    ) {
      return new Response("Forbidden", { status: 403 });
    }

    try {
      await fs.access(filePath);
    } catch {
      if (path.extname(requestedPath)) {
        return new Response("Not found", { status: 404 });
      }

      filePath = path.join(frontendDistPath, "index.html");
    }

    const response = await net.fetch(pathToFileURL(filePath).toString());

    if (path.basename(filePath) !== "index.html") {
      return response;
    }

    const headers = new Headers(response.headers);
    headers.set(
      "Content-Security-Policy",
      desktopContentSecurityPolicy
    );

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  });
};

const openExternalHttps = async (url) => {
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol === "https:") {
      await shell.openExternal(parsedUrl.toString());
    }
  } catch (error) {
    console.error("Could not open external URL:", error.message);
  }
};

const createWindow = async () => {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 650,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void openExternalHttps(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const allowedOrigin = useBuiltUi
      ? "app://gesturelink"
      : new URL(DEV_SERVER_URL).origin;

    if (new URL(url).origin !== allowedOrigin) {
      event.preventDefault();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  if (useBuiltUi) {
    await mainWindow.loadURL("app://gesturelink/");
  } else {
    await mainWindow.loadURL(DEV_SERVER_URL);
  }
};

ipcMain.handle("app:get-version", () => app.getVersion());
ipcMain.handle("cv:gesture:get", () => cvAgent.getGestureState());
ipcMain.handle("cv:camera:start", (_event, workspaceId, sessionId) => {
  cvAgent.startPolling();
  return cvAgent.startCamera(workspaceId, sessionId);
});
ipcMain.handle("cv:camera:stop", (_event, workspaceId, sessionId) =>
  cvAgent.stopCamera(workspaceId, sessionId)
);

app.whenReady().then(async () => {
  if (useBuiltUi) {
    await registerBuiltUiProtocol();
  }

  await createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
}).catch((error) => {
  console.error("GestureLink desktop startup failed:", error);
  app.quit();
});

app.on("before-quit", (event) => {
  if (quitAfterAgentShutdown || !cvAgent.needsShutdown) {
    return;
  }

  event.preventDefault();
  quitAfterAgentShutdown = true;
  void cvAgent.shutdown().finally(() => {
    app.quit();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
