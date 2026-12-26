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

The API must be running locally because browsers cannot launch native Python
processes. Install/start this local agent on every device that needs to use its
own webcam. Do not expose the camera API to the public internet.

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

Public cloud deployment additionally needs a hosting provider and production
MongoDB, ImageKit, JWT, CORS, and frontend API configuration. Keep secrets in
the hosting platform's secret store, not in source control.