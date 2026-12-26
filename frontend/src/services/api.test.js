import { afterEach, describe, expect, it, vi } from "vitest";
import {
  API_BASE_URL,
  getCurrentUser,
  normalizeApiBaseUrl,
  startGestureCamera,
  stopGestureCamera,
  uploadFile,
} from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("gesture camera desktop bridge", () => {
  it("starts camera through the Electron preload API", async () => {
    const startCamera = vi.fn().mockResolvedValue({ status: "starting" });
    vi.stubGlobal("window", {
      gestureLink: { isDesktop: true, startCamera },
    });

    await expect(
      startGestureCamera("workspace-1", "session-1")
    ).resolves.toEqual({ status: "starting" });

    expect(startCamera).toHaveBeenCalledWith(
      "workspace-1",
      "session-1"
    );
  });

  it("stops camera through the Electron preload API", async () => {
    const stopCamera = vi.fn().mockResolvedValue({ status: "idle" });
    vi.stubGlobal("window", {
      gestureLink: { isDesktop: true, stopCamera },
    });

    await expect(
      stopGestureCamera("workspace-1", "session-1")
    ).resolves.toEqual({ status: "idle" });

    expect(stopCamera).toHaveBeenCalledWith(
      "workspace-1",
      "session-1"
    );
  });

  it("keeps using the local HTTP API in a regular browser", async () => {
    vi.stubGlobal("window", { gestureLink: { isDesktop: false } });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "starting" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await startGestureCamera("workspace-1", "session-1");

    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8001/camera/start",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          workspaceId: "workspace-1",
          sessionId: "session-1",
        }),
      })
    );
  });
});

describe("backend API configuration", () => {
  it("normalizes a Render host and preserves an explicit API path", () => {
    expect(normalizeApiBaseUrl("gesturelink-api.onrender.com"))
      .toBe("https://gesturelink-api.onrender.com/api");
    expect(normalizeApiBaseUrl("https://api.example.com/api/"))
      .toBe("https://api.example.com/api");
  });

  it("uses the configured API base for authenticated JSON requests", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => "test-token",
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ user: { id: "user-1" } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await getCurrentUser();

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE_URL}/auth/me`,
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer test-token",
        }),
      })
    );
  });

  it("preserves browser-generated multipart headers for file uploads", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => "test-token",
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ file: { id: "file-1" } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await uploadFile(
      "workspace-1",
      new Blob(["sample"], { type: "text/plain" })
    );

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_BASE_URL}/files/upload`);
    expect(options.headers["Content-Type"]).toBeUndefined();
    expect(options.headers.Authorization).toBe("Bearer test-token");
    expect(options.body).toBeInstanceOf(FormData);
  });
});
