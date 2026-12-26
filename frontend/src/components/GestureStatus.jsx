
import { useEffect, useRef, useState } from "react";
import {
  cameraErrorMessage,
  createBrowserGestureSession,
} from "../services/browserGestureDetector";

const GestureStatus = ({ onGestureChange, onServiceStateChange }) => {
  const [gesture, setGesture] = useState("CONNECTING...");
  const [serviceMessage, setServiceMessage] = useState("");
  const videoRef = useRef(null);

  useEffect(() => {
    let active = true;
    let session;
    let animationFrameId;
    const desktopBridge = typeof window === "undefined"
      ? null
      : window.gestureLink;

    const applyGestureState = (data) => {
      if (!active) {
        return;
      }

      const nextGesture = data?.gesture || "NO HAND";
      const serviceState = data?.status === "running"
        ? "connected"
        : data?.status === "error"
          ? "error"
          : data?.status === "offline"
            ? "offline"
            : "connecting";

      setGesture(
        serviceState === "error"
          ? "CAMERA SERVICE ERROR"
          : serviceState === "offline"
            ? "CAMERA SERVICE OFFLINE"
            : serviceState === "connecting"
              ? "CONNECTING..."
              : nextGesture
      );
      setServiceMessage(data?.error || "");
      onGestureChange?.(nextGesture);
      onServiceStateChange?.(serviceState, data?.error);
    };

    const reportOffline = (error) => {
      if (!active) {
        return;
      }

      const errorMessage = error?.message ||
        "The local camera agent is unavailable.";
      setGesture("CAMERA SERVICE OFFLINE");
      setServiceMessage(errorMessage);
      onGestureChange?.("CAMERA SERVICE OFFLINE");
      onServiceStateChange?.("offline", errorMessage);
    };

    if (desktopBridge?.isDesktop) {
      const unsubscribe = desktopBridge.onGestureUpdate(
        applyGestureState
      );
      desktopBridge.getGestureState()
        .then(applyGestureState)
        .catch(reportOffline);

      return () => {
        active = false;
        unsubscribe();
      };
    }

    onServiceStateChange?.("connecting");

    const startBrowserCamera = async () => {
      try {
        session = await createBrowserGestureSession(videoRef.current);
        if (!active) {
          session.stop();
          return;
        }

        onServiceStateChange?.("connected");
        let lastDetectionAt = 0;
        const detectFrame = (timestamp) => {
          if (!active) {
            return;
          }

          if (timestamp - lastDetectionAt >= 100) {
            lastDetectionAt = timestamp;
            try {
              const nextGesture = session.detect(timestamp);
              setGesture(nextGesture);
              onGestureChange?.(nextGesture);
            } catch (error) {
              active = false;
              session.stop();
              setGesture("CAMERA DETECTION ERROR");
              setServiceMessage(cameraErrorMessage(error));
              onGestureChange?.("NO HAND");
              onServiceStateChange?.("error", cameraErrorMessage(error));
              return;
            }
          }

          animationFrameId = requestAnimationFrame(detectFrame);
        };
        animationFrameId = requestAnimationFrame(detectFrame);
      } catch (error) {
        if (!active) {
          return;
        }

        const message = cameraErrorMessage(error);
        setGesture("CAMERA UNAVAILABLE");
        setServiceMessage(message);
        onGestureChange?.("NO HAND");
        onServiceStateChange?.("offline", message);
      }
    };

    startBrowserCamera();

    return () => {
      active = false;
      cancelAnimationFrame(animationFrameId);
      session?.stop();
    };
  }, [onGestureChange, onServiceStateChange]);

  const isDesktop = typeof window !== "undefined" &&
    Boolean(window.gestureLink?.isDesktop);

  return (
    <section
      style={{
        marginTop: 20,
        padding: 20,
        border: "1px solid #d1d5db",
        borderRadius: 12,
      }}
    >
      <h3>GestureLink Live Gesture</h3>
      <p>
        Detected gesture: <strong>{gesture}</strong>
      </p>
      {!isDesktop && (
        <>
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            aria-label="Local camera preview"
            style={{
              display: "block",
              width: "100%",
              maxWidth: 320,
              aspectRatio: "4 / 3",
              objectFit: "cover",
              transform: "scaleX(-1)",
              background: "#111827",
              borderRadius: 8,
            }}
          />
          <small>Your camera video is processed on this device.</small>
        </>
      )}
      {serviceMessage && (
        <p role="alert" style={{ color: "#b91c1c" }}>
          {serviceMessage}
        </p>
      )}
    </section>
  );
};

export default GestureStatus;