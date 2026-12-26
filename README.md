# GestureLink

## Run a local demo on Windows

Prerequisites: Node.js, Python with the CV service dependencies installed, a
webcam, and a configured `backend/.env` for MongoDB/JWT/ImageKit.

From PowerShell at the project root:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\Start-GestureLink.ps1
```

The launcher reuses healthy services, starts any missing backend/frontend/CV
services in separate terminals, and opens `http://localhost:5173`. The CV API
waits without opening the camera; entering an authorized workspace starts
capture, and leaving it releases the camera.

Browsers cannot launch native Python processes, so browser-only use requires
the local CV API to be running on each device that uses its own webcam. The
Electron desktop app manages its local camera companion. Do not expose the
camera API to the public internet.

## Electron desktop shell (D2)

Install root desktop dependencies once:

```powershell
npm install
```

For the full Electron/Vite development launch, ensure port `5173` is free, then
run from the project root:

```powershell
npm run dev
```

This starts Vite and Electron, but not the backend or CV service; start those
separately if you need sign-in, workspace, or camera functionality.

If the web app and backend are already running from `Start-GestureLink.ps1`,
open the Electron window with:

```powershell
npm run desktop:dev
```

Build the React renderer and preview it in Electron's production protocol:

```powershell
npm run desktop:preview
```

This phase verified the desktop shell and renderer. Camera-agent
integration is described in D3; cloud API/CORS configuration is still pending
in a later phase. The built preview is not yet an end-to-end cloud API test.

## Windows camera companion (D3)

Electron starts the local Python camera service when a workspace requests the
camera, forwards gesture/status updates through its restricted preload API,
and stops the service it started when the desktop app exits. Browser-based
development can still use the local HTTP service.

To build the standalone Windows companion executable, from PowerShell:

```powershell
Set-Location cv-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r build-requirements.txt
.\build-agent.ps1
```

The result is `cv-service\dist\gesturelink-cv.exe`. The final desktop installer
still needs to copy it into the app's `resources\cv-service` folder; installer
configuration is a later phase. For development, Electron starts `camera.py`
using `python` from `PATH`; set `$env:GESTURELINK_PYTHON` to a Python executable
if needed. A healthy service already running on port `8001` is reused and is
not terminated when Electron exits.

## Checks

```powershell
Set-Location backend
npm test
Set-Location ..\frontend
npm test
npm run lint
npm run build
Set-Location ..\cv-service
python -m unittest test_camera.py
```

## Phase D4 — Production API and Readiness

The frontend uses `VITE_API_URL` for all HTTP requests and derives the
Socket.IO origin from it; it defaults to `http://localhost:5000/api` locally.
Copy `frontend/.env.example` to `frontend/.env` for local settings. Set the
production API URL before building the renderer; the desktop CSP is generated
from that build-time URL and packaged desktop builds require HTTPS.

For example, before a production renderer/desktop build in PowerShell:

```powershell
$env:VITE_API_URL = "https://your-render-service.onrender.com/api"
npm run build:frontend
```

The backend accepts `CLIENT_URL` as a comma-separated origin allowlist. In
production set the deployed HTTPS web origin; `app://gesturelink` is added
automatically for the desktop client. Do not use `*`. Copy
`backend/.env.example` to `backend/.env` for local development. Production
`MONGO_URI`, `JWT_SECRET`, and ImageKit credentials belong in the hosting
provider's secret settings, not in source control.

The backend connects to MongoDB before listening. `GET /health/live` reports
process liveness; `GET /health/ready` returns HTTP 200 only after the database
is connected, otherwise HTTP 503. This readiness URL is intended for the
hosting provider's health check.

## Phase D5 — Render and MongoDB Atlas

The root `render.yaml` defines a Render project named `GestureLink` with a free
Node web service and a static frontend. To deploy it:

1. Create an Atlas database, database user, and network access rule. Copy the
   Atlas SRV connection string and replace its username, password, and database
   name; URL-encode special characters in the credentials. For a quick start,
   Atlas M0 is free. Atlas network access must allow Render to connect; allowing
   `0.0.0.0/0` is broad and should only be used if you accept that exposure.
2. In Render, create a Blueprint from this GitHub repository and select
   `render.yaml`; it creates the `GestureLink` project. On the initial prompt, enter `MONGO_URI` and the ImageKit
   credentials. Set `CLIENT_URL` to the static site's HTTPS origin and
   `VITE_API_URL` to the backend's HTTPS URL ending in `/api`; use the actual
   service URLs shown by Render. `JWT_SECRET` is generated by Render.
3. Wait for both services to deploy. Confirm the backend responds with HTTP
   200 at `/health/ready`, then open the static site's URL and test signup,
   login, workspace collaboration, and gesture sharing.
4. Use the same `VITE_API_URL` for a production desktop build. Packaged desktop
   builds require HTTPS. The Windows installer/packaging work is the next
   deployment phase.

The backend Blueprint currently uses Render's free web-service plan, which can
sleep when idle. The first request after idle can be delayed, and real-time
Socket.IO sessions can disconnect while it sleeps. An always-on plan may incur
charges; do not upgrade without reviewing Render pricing.

## Phase D6 — Browser Camera Gestures

The web app runs hand detection in each user's browser with MediaPipe. When a
workspace opens, the browser requests camera permission; the preview and video
processing stay on that device. Only the detected gesture is used by the app.
No Python service or command is required for Vercel users. Camera access needs
HTTPS (or localhost) and the user's permission. The MediaPipe model and WASM
runtime are served as part of the frontend build.