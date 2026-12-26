export const GESTURE_STABLE_MS = 1000;
export const GESTURE_ACTION_COOLDOWN_MS = 1500;

export class GestureController {
  constructor({
    stableDurationMs = GESTURE_STABLE_MS,
    cooldownMs = GESTURE_ACTION_COOLDOWN_MS,
  } = {}) {
    this.stableDurationMs = stableDurationMs;
    this.cooldownMs = cooldownMs;
    this.reset();
  }

  reset() {
    this.modeEnabled = false;
    this.selectedFileId = null;
    this.candidateGesture = null;
    this.candidateSince = null;
    this.lastObservedGesture = null;
    this.lastActionAt = -Infinity;
  }

  observe(gesture, now, { fileIds = [] } = {}) {
    const normalizedGesture = gesture || "NO HAND";
    const isKnownGesture =
      normalizedGesture === "OPEN HAND" ||
      normalizedGesture === "POINT" ||
      normalizedGesture === "FIST";

    if (normalizedGesture !== this.lastObservedGesture) {
      this.lastObservedGesture = normalizedGesture;
      this.candidateGesture = isKnownGesture ? normalizedGesture : null;
      this.candidateSince = isKnownGesture ? now : null;
      return null;
    }

    if (!isKnownGesture || this.candidateGesture !== normalizedGesture) {
      return null;
    }

    if (now - this.candidateSince < this.stableDurationMs) {
      return null;
    }

    if (now - this.lastActionAt < this.cooldownMs) {
      return null;
    }

    if (normalizedGesture === "OPEN HAND") {
      this.modeEnabled = !this.modeEnabled;
      this.lastActionAt = now;
      this.candidateGesture = null;
      this.candidateSince = null;
      return {
        type: "mode",
        modeEnabled: this.modeEnabled,
        message: this.modeEnabled
          ? "Gesture mode activated."
          : "Gesture mode deactivated.",
      };
    }

    if (!this.modeEnabled) {
      return {
        type: "blocked",
        message: "Activate gesture mode with an open hand.",
      };
    }

    if (normalizedGesture === "POINT") {
      if (fileIds.length === 0) {
        this.selectedFileId = null;
        return {
          type: "blocked",
          message: "No files are available to select.",
        };
      }

      const currentIndex = fileIds.indexOf(this.selectedFileId);
      const nextIndex =
        currentIndex === -1 ? 0 : (currentIndex + 1) % fileIds.length;
      this.selectedFileId = fileIds[nextIndex];
      this.lastActionAt = now;
      this.candidateGesture = null;
      this.candidateSince = null;
      return {
        type: "select",
        fileId: this.selectedFileId,
        message: "File selected.",
      };
    }

    if (normalizedGesture === "FIST") {
      if (!this.selectedFileId) {
        return {
          type: "blocked",
          message: "Point at a file before making a fist.",
        };
      }

      const fileId = this.selectedFileId;
      this.lastActionAt = now;
      this.candidateGesture = null;
      this.candidateSince = null;
      return {
        type: "share",
        fileId,
        message: "Sharing the selected file.",
      };
    }

    return null;
  }

  setSelectedFile(fileId) {
    this.selectedFileId = fileId;
  }

  setModeEnabled(modeEnabled) {
    this.modeEnabled = Boolean(modeEnabled);
  }
}
