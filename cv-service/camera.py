
import cv2
import mediapipe as mp
import time
import threading
import re
import sys
from flask import Flask, jsonify, request
from flask_cors import CORS
from pathlib import Path
from collections import Counter, deque
from mediapipe.tasks import python
from mediapipe.tasks.python import vision



app = Flask(__name__)

CORS(
    app,
    resources={
        r"/(gesture|health|camera/(start|stop))": {
            "origins": re.compile(
                r"^http://(localhost|127\.0\.0\.1):\d+$"
            )
        },
    },
)

current_gesture = "NO HAND"
service_status = "idle"
service_error = None
camera_start_event = threading.Event()
camera_lock = threading.Lock()
active_camera_sessions = {}
HEADLESS_MODE = "--headless" in sys.argv


def is_local_frontend_request():
    origin = request.headers.get("Origin", "")
    return bool(
        re.fullmatch(
            r"http://(localhost|127\.0\.0\.1):\d+",
            origin,
        )
    )


@app.post("/camera/start")
def start_camera():
    global service_status, service_error

    if not is_local_frontend_request():
        return jsonify({"error": "Request origin is not allowed."}), 403

    data = request.get_json(silent=True) or {}
    workspace_id = data.get("workspaceId")
    session_id = data.get("sessionId")
    if (
        not isinstance(workspace_id, str)
        or not workspace_id.strip()
        or not isinstance(session_id, str)
        or not session_id.strip()
    ):
        return jsonify({
            "error": "Workspace ID and session ID are required."
        }), 400

    with camera_lock:
        was_active = camera_start_event.is_set()
        active_camera_sessions[session_id] = workspace_id
        camera_start_event.set()
        if not was_active:
            service_status = "starting"
            service_error = None

    return jsonify({"status": service_status}), 202


@app.post("/camera/stop")
def stop_camera():
    global service_status

    if not is_local_frontend_request():
        return jsonify({"error": "Request origin is not allowed."}), 403

    data = request.get_json(silent=True) or {}
    workspace_id = data.get("workspaceId")
    session_id = data.get("sessionId")
    if (
        not isinstance(workspace_id, str)
        or not workspace_id.strip()
        or not isinstance(session_id, str)
        or not session_id.strip()
    ):
        return jsonify({
            "error": "Workspace ID and session ID are required."
        }), 400

    with camera_lock:
        if active_camera_sessions.get(session_id) == workspace_id:
            active_camera_sessions.pop(session_id, None)
        if not active_camera_sessions:
            camera_start_event.clear()
            service_status = "stopping"

    return jsonify({"status": service_status}), 202

@app.get("/gesture")
def get_gesture():
    return jsonify({
        "gesture": current_gesture,
        "status": service_status,
        "error": service_error,
    })


@app.get("/health")
def health():
    return jsonify({
        "service": "gesturelink-cv",
        "status": service_status,
        "gesture": current_gesture,
        "error": service_error,
    })


def get_model_path():
    bundle_directory = Path(
        getattr(sys, "_MEIPASS", Path(__file__).resolve().parent)
    )
    return bundle_directory / "hand_landmarker.task"


# Standard MediaPipe hand landmark connections.
CONNECTIONS = [
    (0, 1), (1, 2), (2, 3), (3, 4),
    (0, 5), (5, 6), (6, 7), (7, 8),
    (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16),
    (13, 17), (17, 18), (18, 19), (19, 20),
    (0, 17),
]


def classify_gesture(landmarks):
    """
    Classify a hand using its 21 normalized landmarks.
    This is a basic rule-based classifier, not a trained model.
    """

    # Landmark IDs for each finger tip and its PIP joint.
    fingers = {
        "index": (8, 6),
        "middle": (12, 10),
        "ring": (16, 14),
        "pinky": (20, 18),
    }

    extended = {}

    # In image coordinates, a smaller y value is higher on screen.
    for name, (tip_id, joint_id) in fingers.items():
        extended[name] = (
            landmarks[tip_id].y < landmarks[joint_id].y
        )

    index = extended["index"]
    middle = extended["middle"]
    ring = extended["ring"]
    pinky = extended["pinky"]

    if index and middle and ring and pinky:
        return "OPEN HAND"

    if index and not middle and not ring and not pinky:
        return "POINT"

    if not index and not middle and not ring and not pinky:
        return "FIST"

    return "UNKNOWN"


def capture_camera():
    global current_gesture, service_status, service_error

    if not camera_start_event.is_set():
        return

    model_path = get_model_path()

    if not model_path.exists():
        service_status = "error"
        service_error = f"Model not found: {model_path}"
        print(f"ERROR: {service_error}")
        return

    camera = cv2.VideoCapture(0, cv2.CAP_DSHOW)

    if not camera.isOpened():
        service_status = "error"
        service_error = (
            "Could not open webcam. Close other apps using the camera "
            "and check Windows camera permissions."
        )
        print(f"ERROR: {service_error}")
        camera.release()
        return

    camera.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)

    try:
        options = vision.HandLandmarkerOptions(
            base_options=python.BaseOptions(
                model_asset_path=str(model_path)
            ),
            running_mode=vision.RunningMode.VIDEO,
            num_hands=1,
            min_hand_detection_confidence=0.6,
            min_hand_presence_confidence=0.6,
            min_tracking_confidence=0.6,
        )
    except Exception as error:
        service_status = "error"
        service_error = f"Could not initialize MediaPipe: {error}"
        camera.release()
        print(f"ERROR: {service_error}")
        return

    # Keep the last five predictions to reduce flickering.
    recent_gestures = deque(maxlen=5)
    last_timestamp = 0
    current_gesture = "NO HAND"

    try:
        with vision.HandLandmarker.create_from_options(options) as landmarker:
            print("GestureLink gesture recognition started.")
            print("Try OPEN HAND, FIST, and POINT.")
            if not HEADLESS_MODE:
                print("Press Q to quit.")

            service_status = "running"
            service_error = None
            while camera_start_event.is_set():
                success, frame = camera.read()

                if not success:
                    service_status = "error"
                    service_error = (
                        "Could not read a webcam frame. Check camera "
                        "permissions and reconnect the camera."
                    )
                    print(f"ERROR: {service_error}")
                    break

                frame = cv2.flip(frame, 1)
                rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

                timestamp_ms = time.monotonic_ns() // 1_000_000
                timestamp_ms = max(timestamp_ms, last_timestamp + 1)
                last_timestamp = timestamp_ms

                mp_image = mp.Image(
                    image_format=mp.ImageFormat.SRGB,
                    data=rgb_frame,
                )

                result = landmarker.detect_for_video(
                    mp_image, timestamp_ms
                )

                gesture = "NO HAND"
                color = (0, 0, 255)

                if result.hand_landmarks:
                    landmarks = result.hand_landmarks[0]
                    height, width, _ = frame.shape

                    gesture = classify_gesture(landmarks)
                    recent_gestures.append(gesture)

                    # Use the most common recent prediction.
                    stable_gesture = Counter(
                        recent_gestures
                    ).most_common(1)[0][0]

                    # Draw the hand skeleton.
                    for start_id, end_id in CONNECTIONS:
                        start = landmarks[start_id]
                        end = landmarks[end_id]

                        start_point = (
                            int(start.x * width),
                            int(start.y * height),
                        )
                        end_point = (
                            int(end.x * width),
                            int(end.y * height),
                        )

                        cv2.line(
                            frame,
                            start_point,
                            end_point,
                            (0, 255, 0),
                            2,
                        )

                    # Draw all 21 landmarks.
                    for point in landmarks:
                        x = int(point.x * width)
                        y = int(point.y * height)
                        cv2.circle(
                            frame, (x, y), 4, (0, 100, 255), -1
                        )

                    gesture = stable_gesture

                    if gesture == "OPEN HAND":
                        color = (0, 255, 0)
                    elif gesture == "FIST":
                        color = (255, 100, 0)
                    elif gesture == "POINT":
                        color = (0, 255, 255)

                else:
                    recent_gestures.clear()

                cv2.putText(
                    frame,
                    f"Gesture: {gesture}",
                    (15, 40),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.9,
                    color,
                    2,
                )

                cv2.putText(
                    frame,
                    "Q = Quit",
                    (15, 75),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (255, 255, 255),
                    1,
                )

                current_gesture = gesture

                if not HEADLESS_MODE:
                    cv2.imshow("GestureLink - Gesture Recognition", frame)

                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        with camera_lock:
                            active_camera_sessions.clear()
                            camera_start_event.clear()
                        break

    except Exception as error:
        service_status = "error"
        service_error = str(error)
        print("Gesture recognition error:", error)

    finally:
        camera.release()
        if not HEADLESS_MODE:
            cv2.destroyAllWindows()
        current_gesture = "NO HAND"
        if service_status != "error":
            service_status = "idle"
            service_error = None
        print("Camera closed.")


def camera_worker():
    global service_status, service_error

    while True:
        camera_start_event.wait()
        try:
            capture_camera()
        except Exception as error:
            service_status = "error"
            service_error = f"Gesture recognition error: {error}"
            print(f"ERROR: {service_error}")

        if service_status == "error":
            camera_start_event.clear()


def main():
    if "--check-bundle" in sys.argv:
        model_path = get_model_path()
        if not model_path.is_file():
            raise FileNotFoundError(
                f"Bundled MediaPipe model not found: {model_path}"
            )
        print(f"GestureLink camera bundle is ready: {model_path}")
        return

    threading.Thread(
        target=lambda: app.run(
            host="127.0.0.1",
            port=8001,
            debug=False,
            use_reloader=False,
        ),
        daemon=True,
    ).start()

    threading.Thread(
        target=camera_worker,
        daemon=True,
    ).start()

    print("GestureLink camera service is ready and waiting for a workspace.")
    threading.Event().wait()


if __name__ == "__main__":
    main()
