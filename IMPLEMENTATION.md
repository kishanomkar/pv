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

The CV API must run on each computer that uses its own webcam. A regular
browser cannot start a native Python process; package the agent with a desktop
app or install it as a per-user startup app for production use. Do not expose
the camera API publicly.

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
