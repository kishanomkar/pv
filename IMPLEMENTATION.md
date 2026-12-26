# GestureLink Implementation Notes

## Phase 4.12

- Added a gesture state machine with a one-second stability threshold and a 1.5-second action cooldown.
- An open hand toggles gesture mode.
- A stable point gesture cycles through workspace files and highlights the selected file.
- A stable fist gesture asks the authenticated backend to share the selected file.
- Holding a recognized gesture does not repeat the action until the gesture changes.
- The workspace, file, and user are revalidated on the Socket.IO server before sharing.
- A `file:shared` event announces the selected file to other workspace members.

## Phase 5 Improvements

- Added manual gesture-mode activation for keyboard/mouse recovery.
- Added visible selected-file and gesture-service status.
- Added camera-service offline feedback.
- Added a `/health` endpoint to the Flask gesture service.
- Flask runs idle until a workspace requests the camera. The frontend starts capture when the workspace opens and requests camera shutdown when it closes.
- Flask reports startup and camera errors through the API instead of appearing as an unreachable service.
- Preserved the existing ImageKit/MongoDB upload, download, and expiration flow.

## Starting the Local Demo

From the project root, launch the local stack with:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\Start-GestureLink.ps1
```

The launcher starts missing backend, frontend, and local CV API services in
separate terminals, reuses healthy ones, and opens the app. The camera agent
waits without opening the webcam until an authorized workspace loads; it
releases the camera when the workspace closes. Check
`http://127.0.0.1:8001/health` for CV service state.

Browser-only use requires the CV API to run on each computer using its own
webcam because browsers cannot start native Python processes. The Electron
desktop app manages its local camera companion. Do not expose the camera API
publicly.

## Phase D2 — Electron Shell

The root `package.json` provides Electron/Vite development and built-UI
preview scripts. Run `npm install` at the project root once, then use
`npm run desktop:dev` when the local web/backend services are already running,
or `npm run dev` to start Vite and Electron together (the latter does not start
the backend or CV service). `npm run desktop:preview` builds the React UI and
opens it via the secure `app://gesturelink/` protocol.

The Electron window uses context isolation, a sandboxed renderer, no Node.js
integration, a limited preload API, navigation restrictions, and a CSP.
Camera-process packaging/lifecycle and production cloud origins are not part
of D2; they remain for D3/D4.

## Phase D3 — Local Camera Companion

- Electron starts the camera agent on first workspace camera request and
  routes start/stop requests through IPC rather than exposing the Python API
  to the packaged renderer.
- Gesture and camera status changes are polled by the Electron main process
  and forwarded as preload events.
- The Electron process stops only an agent it launched; a pre-existing
  browser-development service is reused without taking ownership.
- `camera.py --headless` captures gestures without opening an OpenCV window.
- PyInstaller includes the MediaPipe model and its runtime files in
  `cv-service\dist\gesturelink-cv.exe`. The later installer phase must include
  this executable under `resources\cv-service`.

Build the Windows companion from `cv-service` using a virtual environment and
`python -m pip install -r build-requirements.txt`, then run
`.\build-agent.ps1`. Electron development uses `python` from `PATH`, or the
`GESTURELINK_PYTHON` environment variable when set.

## Phase D4 — Production URLs and Readiness

- Centralized HTTP requests under `VITE_API_URL` and derived the Socket.IO
  origin from the same backend URL.
- Added build-time URL metadata so Electron's production CSP permits only the
  configured API and socket endpoints. Packaged builds require HTTPS.
- Backend Express and Socket.IO CORS share a validated comma-separated
  `CLIENT_URL` allowlist. Production configuration requires HTTPS origins
  (plus the exact `app://gesturelink` desktop origin when applicable).
- Backend startup now waits for a successful MongoDB connection before
  listening, and exposes liveness/readiness health routes.
- Added secret-free backend and frontend `.env.example` templates.

## Phase D5 — Render Blueprint

- Added a root `render.yaml` for the `GestureLink` Render project, backend API,
  and static frontend, including health checks, SPA fallback routing, generated
  JWT signing secret, and dashboard prompts for database, ImageKit, and
  deployment-origin settings.
- Normalized bare Render hosts to HTTPS in API URL, Electron CSP, and backend
  CORS configuration. Production CORS explicitly includes the desktop origin.
- Documented Atlas setup, Blueprint configuration, smoke tests, and free-tier
  sleep/Socket.IO limitations in the README.

## Phase D6 — Browser-Native Gesture Detection

- Replaced the browser's localhost Python-service polling with MediaPipe hand
  detection in the browser. The existing Electron camera-agent bridge remains
  available for desktop builds.
- Requests camera permission upon opening a workspace, shows a local preview,
  and stops the stream when leaving the workspace.
- Serves the hand model and MediaPipe WASM runtime from the frontend build.
  Camera frames are processed locally and are not uploaded.

## Test Commands

Run from the project root:

```powershell
cd backend
npm test

cd ..\frontend
npm test
npm run build
npm run lint

cd ..\cv-service
python -m unittest test_camera.py
```
