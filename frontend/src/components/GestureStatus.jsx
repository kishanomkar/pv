
import { useEffect, useState } from "react";

const GestureStatus = ({ onGestureChange, onServiceStateChange }) => {
  const [gesture, setGesture] = useState("CONNECTING...");
  const [serviceMessage, setServiceMessage] = useState("");

  useEffect(() => {
    let active = true;

    const pollGesture = async () => {
      try {
        const response = await fetch(
          "http://127.0.0.1:8001/gesture"
        );

        if (!response.ok) {
          throw new Error("Gesture service unavailable");
        }

        const data = await response.json();

        if (active) {
          const nextGesture = data.gesture || "NO HAND";
          const serviceState = data.status === "running"
            ? "connected"
            : data.status === "error"
              ? "error"
              : "connecting";

          setGesture(
            serviceState === "error"
              ? "CAMERA SERVICE ERROR"
              : serviceState === "connecting"
                ? "CONNECTING..."
                : nextGesture
          );
          setServiceMessage(data.error || "");
          onGestureChange?.(nextGesture);
          onServiceStateChange?.(serviceState, data.error);
        }
      } catch {
        if (active) {
          setGesture("CAMERA SERVICE OFFLINE");
          setServiceMessage("Start the CV service with python camera.py.");
          onGestureChange?.("CAMERA SERVICE OFFLINE");
          onServiceStateChange?.(
            "offline",
            "Gesture API is unreachable. Start the CV service with python camera.py."
          );
        }
      }
    };

    pollGesture();
    const intervalId = setInterval(pollGesture, 500);

    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, [onGestureChange, onServiceStateChange]);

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
      {serviceMessage && (
        <p role="alert" style={{ color: "#b91c1c" }}>
          {serviceMessage}
        </p>
      )}
    </section>
  );
};

export default GestureStatus;