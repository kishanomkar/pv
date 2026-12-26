import {
  FilesetResolver,
  HandLandmarker,
} from "@mediapipe/tasks-vision";
import { classifyHandLandmarks } from "../utils/classifyGesture";

const MODEL_PATH = "/models/hand_landmarker.task";
const WASM_PATH = "/mediapipe/wasm";

export const createBrowserGestureSession = async (video) => {
  let stream;
  let landmarker;
  let stopped = false;

  const stop = () => {
    if (stopped) {
      return;
    }
    stopped = true;
    landmarker?.close();
    stream?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  };

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("This browser does not support camera access.");
    }

    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
    });
    video.srcObject = stream;
    await video.play();

    const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
    landmarker = await HandLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: MODEL_PATH,
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      numHands: 1,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.6,
    });

    return {
      detect: (timestamp) => {
        const result = landmarker.detectForVideo(video, timestamp);
        return classifyHandLandmarks(result.landmarks[0]);
      },
      stop,
    };
  } catch (error) {
    stop();
    throw error;
  }
};

export const cameraErrorMessage = (error) => {
  if (error?.name === "NotAllowedError" || error?.name === "SecurityError") {
    return "Allow camera access for this site in your browser, then reload.";
  }

  if (error?.name === "NotFoundError") {
    return "No camera was found on this device.";
  }

  if (error?.name === "NotReadableError") {
    return "The camera is unavailable or being used by another app.";
  }

  return error?.message || "Could not start browser gesture detection.";
};
