import { describe, expect, it } from "vitest";
import { classifyHandLandmarks } from "./classifyGesture";

const landmarksFor = (extendedFingers) => {
  const landmarks = Array.from({ length: 21 }, () => ({ y: 0.5 }));
  const fingers = [
    ["index", 8, 6],
    ["middle", 12, 10],
    ["ring", 16, 14],
    ["pinky", 20, 18],
  ];

  for (const [name, tip, joint] of fingers) {
    landmarks[tip].y = extendedFingers.includes(name) ? 0.2 : 0.8;
    landmarks[joint].y = 0.5;
  }

  return landmarks;
};

describe("classifyHandLandmarks", () => {
  it("recognizes open hand, point, and fist poses", () => {
    expect(classifyHandLandmarks(
      landmarksFor(["index", "middle", "ring", "pinky"])
    )).toBe("OPEN HAND");
    expect(classifyHandLandmarks(
      landmarksFor(["index"])
    )).toBe("POINT");
    expect(classifyHandLandmarks(
      landmarksFor([])
    )).toBe("FIST");
  });

  it("handles absent and incomplete hand landmarks", () => {
    expect(classifyHandLandmarks(undefined)).toBe("NO HAND");
    expect(classifyHandLandmarks([{ y: 0.5 }])).toBe("UNKNOWN");
  });

  it("returns unknown for other finger combinations", () => {
    expect(classifyHandLandmarks(
      landmarksFor(["index", "middle"])
    )).toBe("UNKNOWN");
  });
});
