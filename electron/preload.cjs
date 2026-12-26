const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld(
  "gestureLink",
  Object.freeze({
    isDesktop: true,
    platform: process.platform,
    getVersion: () => ipcRenderer.invoke("app:get-version"),
    getGestureState: () => ipcRenderer.invoke("cv:gesture:get"),
    startCamera: (workspaceId, sessionId) =>
      ipcRenderer.invoke("cv:camera:start", workspaceId, sessionId),
    stopCamera: (workspaceId, sessionId) =>
      ipcRenderer.invoke("cv:camera:stop", workspaceId, sessionId),
    onGestureUpdate: (callback) => {
      if (typeof callback !== "function") {
        throw new TypeError("Gesture update listener must be a function.");
      }

      const listener = (_event, state) => callback(state);
      ipcRenderer.on("cv:gesture-update", listener);

      return () => {
        ipcRenderer.removeListener("cv:gesture-update", listener);
      };
    },
  })
);
