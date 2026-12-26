const test = require("node:test");
const assert = require("node:assert/strict");

const {
  isWorkspaceMember,
  isFileShareable,
} = require("../src/utils/gestureShareValidation");

test("isWorkspaceMember accepts a member user id", () => {
  const workspace = {
    members: [{ toString: () => "user-1" }, "user-2"],
  };

  assert.equal(isWorkspaceMember(workspace, "user-1"), true);
});

test("isWorkspaceMember rejects a non-member user id", () => {
  const workspace = { members: ["user-2"] };
  assert.equal(isWorkspaceMember(workspace, "user-1"), false);
});

test("isFileShareable accepts an unexpired file in the workspace", () => {
  const now = new Date("2026-12-26T06:00:00Z");
  const file = {
    workspaceId: { toString: () => "workspace-1" },
    expiresAt: new Date("2026-12-26T07:00:00Z"),
  };

  assert.equal(isFileShareable(file, "workspace-1", now), true);
});

test("isFileShareable rejects expired or wrong-workspace files", () => {
  const now = new Date("2026-12-26T06:00:00Z");

  assert.equal(
    isFileShareable(
      {
        workspaceId: { toString: () => "workspace-1" },
        expiresAt: new Date("2026-12-26T05:59:00Z"),
      },
      "workspace-1",
      now
    ),
    false
  );

  assert.equal(
    isFileShareable(
      {
        workspaceId: { toString: () => "workspace-2" },
        expiresAt: new Date("2026-12-26T07:00:00Z"),
      },
      "workspace-1",
      now
    ),
    false
  );
});
