import { describe, expect, it } from "vitest";
import { GestureController } from "./gestureController";

describe("GestureController", () => {
  it("activates gesture mode only after a stable open hand", () => {
    const controller = new GestureController({
      stableDurationMs: 1000,
      cooldownMs: 1500,
    });

    expect(controller.observe("OPEN HAND", 0)).toBeNull();
    const action = controller.observe("OPEN HAND", 1000);
    expect(action).toEqual({
      type: "mode",
      modeEnabled: true,
      message: "Gesture mode activated.",
    });
  });

  it("blocks point and fist actions while gesture mode is inactive", () => {
    const controller = new GestureController({
      stableDurationMs: 1000,
      cooldownMs: 1500,
    });

    controller.observe("POINT", 0);
    expect(
      controller.observe("POINT", 1000, { fileIds: ["file-1"] })
    ).toMatchObject({ type: "blocked" });
  });

  it("cycles file selection with a stable point gesture", () => {
    const controller = new GestureController({
      stableDurationMs: 1000,
      cooldownMs: 1500,
    });
    controller.setModeEnabled(true);

    controller.observe("POINT", 0);
    const action = controller.observe("POINT", 1000, {
      fileIds: ["file-1", "file-2"],
    });

    expect(action).toMatchObject({
      type: "select",
      fileId: "file-1",
    });
  });

  it("shares the selected file once with a stable fist", () => {
    const controller = new GestureController({
      stableDurationMs: 1000,
      cooldownMs: 1500,
    });
    controller.setModeEnabled(true);
    controller.setSelectedFile("file-2");

    controller.observe("FIST", 0);
    const action = controller.observe("FIST", 1000);

    expect(action).toMatchObject({
      type: "share",
      fileId: "file-2",
    });
  });

  it("handles an empty file list safely", () => {
    const controller = new GestureController({
      stableDurationMs: 1000,
      cooldownMs: 1500,
    });
    controller.setModeEnabled(true);

    controller.observe("POINT", 0);
    expect(
      controller.observe("POINT", 1000, { fileIds: [] })
    ).toMatchObject({ type: "blocked" });
  });
});
