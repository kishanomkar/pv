const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createCorsOrigin,
  parseClientOrigins,
} = require("../src/config/clientOrigins");

test("uses localhost and desktop origins by default in development", () => {
  assert.deepEqual(parseClientOrigins("", "development"), [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "app://gesturelink",
  ]);
});

test("parses a comma-separated origin allowlist", () => {
  assert.deepEqual(
    parseClientOrigins(
      " https://gesturelink.example/, app://gesturelink, https://gesturelink.example ",
      "production"
    ),
    ["https://gesturelink.example", "app://gesturelink"]
  );
});

test("normalizes Render hosts and always allows the desktop origin in production", () => {
  assert.deepEqual(
    parseClientOrigins("gesturelink-web.onrender.com", "production"),
    [
      "https://gesturelink-web.onrender.com",
      "app://gesturelink",
    ]
  );
});

test("keeps development origins available alongside configured origins", () => {
  const origins = parseClientOrigins(
    "https://preview.gesturelink.example",
    "development"
  );

  assert.ok(origins.includes("https://preview.gesturelink.example"));
  assert.ok(origins.includes("app://gesturelink"));
  assert.ok(origins.includes("http://localhost:5173"));
});

test("requires production origins and rejects insecure or non-origin URLs", () => {
  assert.throws(
    () => parseClientOrigins("", "production"),
    /CLIENT_URL must be set in production/
  );
  assert.throws(
    () => parseClientOrigins("http://gesturelink.example", "production"),
    /must use HTTPS/
  );
  assert.throws(
    () => parseClientOrigins("https://gesturelink.example/app", "production"),
    /must be HTTP\(S\) origins/
  );
});

test("CORS allows only configured origins and requests without an Origin", async () => {
  const checkOrigin = createCorsOrigin(["https://gesturelink.example"]);
  const check = (origin) => new Promise((resolve, reject) => {
    checkOrigin(origin, (error, allowed) => {
      if (error) {
        reject(error);
      } else {
        resolve(allowed);
      }
    });
  });

  assert.equal(await check("https://gesturelink.example"), true);
  assert.equal(await check("https://untrusted.example"), false);
  assert.equal(await check(undefined), true);
});
