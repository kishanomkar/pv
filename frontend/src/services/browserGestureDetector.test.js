import { describe, expect, it } from "vitest";
import { cameraErrorMessage } from "./browserGestureDetector";

describe("cameraErrorMessage", () => {
  it("explains browser camera permission and availability errors", () => {
    expect(cameraErrorMessage({ name: "NotAllowedError" }))
      .toMatch(/Allow camera access/);
    expect(cameraErrorMessage({ name: "NotFoundError" }))
      .toMatch(/No camera was found/);
    expect(cameraErrorMessage({ name: "NotReadableError" }))
      .toMatch(/being used by another app/);
  });
});
