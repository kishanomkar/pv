export const classifyHandLandmarks = (landmarks) => {
  if (!landmarks?.length) {
    return "NO HAND";
  }

  if (landmarks.length < 21) {
    return "UNKNOWN";
  }

  const isExtended = (tip, joint) =>
    landmarks[tip].y < landmarks[joint].y;
  const index = isExtended(8, 6);
  const middle = isExtended(12, 10);
  const ring = isExtended(16, 14);
  const pinky = isExtended(20, 18);

  if (index && middle && ring && pinky) {
    return "OPEN HAND";
  }

  if (index && !middle && !ring && !pinky) {
    return "POINT";
  }

  if (!index && !middle && !ring && !pinky) {
    return "FIST";
  }

  return "UNKNOWN";
};
