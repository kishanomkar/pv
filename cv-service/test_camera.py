import unittest
import tempfile
from types import SimpleNamespace
from pathlib import Path
from unittest.mock import patch

import camera


def point(id, y):
    return SimpleNamespace(y=y)


def landmarks_for(index, middle, ring, pinky):
    points = [SimpleNamespace(y=0.5) for _ in range(21)]
    for tip_id, joint_id in ((8, 6), (12, 10), (16, 14), (20, 18)):
        points[joint_id].y = 0.5

    points[8].y = 0.3 if index else 0.7
    points[12].y = 0.3 if middle else 0.7
    points[16].y = 0.3 if ring else 0.7
    points[20].y = 0.3 if pinky else 0.7
    return points


class GestureClassifierTests(unittest.TestCase):
    def test_open_hand(self):
        self.assertEqual(
            camera.classify_gesture(landmarks_for(True, True, True, True)),
            "OPEN HAND",
        )

    def test_point(self):
        self.assertEqual(
            camera.classify_gesture(landmarks_for(True, False, False, False)),
            "POINT",
        )

    def test_fist(self):
        self.assertEqual(
            camera.classify_gesture(landmarks_for(False, False, False, False)),
            "FIST",
        )

    def test_gesture_endpoint_reports_camera_startup_error(self):
        camera.service_status = "error"
        camera.service_error = "Could not open webcam."

        response = camera.app.test_client().get("/gesture")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["status"], "error")
        self.assertEqual(response.json["error"], "Could not open webcam.")

    def test_health_endpoint_reports_running_state(self):
        camera.service_status = "running"
        camera.service_error = None

        response = camera.app.test_client().get("/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["service"], "gesturelink-cv")
        self.assertEqual(response.json["status"], "running")
        self.assertIsNone(response.json["error"])

    def test_model_path_uses_pyinstaller_bundle_directory(self):
        with tempfile.TemporaryDirectory() as bundle_directory:
            with patch.object(
                camera.sys,
                "_MEIPASS",
                bundle_directory,
                create=True,
            ):
                self.assertEqual(
                    camera.get_model_path(),
                    Path(bundle_directory) / "hand_landmarker.task",
                )

    def test_workspace_start_and_stop_control_camera_request(self):
        camera.active_camera_sessions.clear()
        camera.camera_start_event.clear()
        client = camera.app.test_client()
        headers = {"Origin": "http://localhost:5173"}
        payload = {
            "workspaceId": "workspace-1",
            "sessionId": "session-1",
        }

        start_response = client.post(
            "/camera/start",
            json=payload,
            headers=headers,
        )
        self.assertEqual(start_response.status_code, 202)
        self.assertTrue(camera.camera_start_event.is_set())
        self.assertEqual(
            camera.active_camera_sessions["session-1"],
            "workspace-1",
        )

        stop_response = client.post(
            "/camera/stop",
            json=payload,
            headers=headers,
        )
        self.assertEqual(stop_response.status_code, 202)
        self.assertFalse(camera.camera_start_event.is_set())
        self.assertNotIn("session-1", camera.active_camera_sessions)

    def test_camera_control_rejects_non_local_origin(self):
        response = camera.app.test_client().post(
            "/camera/start",
            json={
                "workspaceId": "workspace-1",
                "sessionId": "session-1",
            },
            headers={"Origin": "https://example.com"},
        )

        self.assertEqual(response.status_code, 403)

    def test_camera_stays_open_until_all_workspace_sessions_leave(self):
        camera.active_camera_sessions.clear()
        camera.camera_start_event.clear()
        client = camera.app.test_client()
        headers = {"Origin": "http://localhost:5173"}

        for session_id in ("session-1", "session-2"):
            response = client.post(
                "/camera/start",
                json={
                    "workspaceId": "workspace-1",
                    "sessionId": session_id,
                },
                headers=headers,
            )
            self.assertEqual(response.status_code, 202)

        client.post(
            "/camera/stop",
            json={
                "workspaceId": "workspace-1",
                "sessionId": "session-1",
            },
            headers=headers,
        )
        self.assertTrue(camera.camera_start_event.is_set())

        client.post(
            "/camera/stop",
            json={
                "workspaceId": "workspace-1",
                "sessionId": "session-2",
            },
            headers=headers,
        )
        self.assertFalse(camera.camera_start_event.is_set())


if __name__ == "__main__":
    unittest.main()
