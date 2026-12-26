const test = require("node:test");
const assert = require("node:assert/strict");
const { app } = require("../src/server");

test("liveness succeeds while readiness reports a disconnected database", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  }));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const liveResponse = await fetch(`${baseUrl}/health/live`);
  const readyResponse = await fetch(`${baseUrl}/health/ready`);
  const desktopResponse = await fetch(`${baseUrl}/health/live`, {
    headers: { Origin: "app://gesturelink" },
  });
  const untrustedResponse = await fetch(`${baseUrl}/health/live`, {
    headers: { Origin: "https://untrusted.example" },
  });

  assert.equal(liveResponse.status, 200);
  assert.deepEqual(await liveResponse.json(), { status: "live" });
  assert.equal(readyResponse.status, 503);
  assert.deepEqual(await readyResponse.json(), {
    status: "not_ready",
    database: "disconnected",
  });
  assert.equal(
    desktopResponse.headers.get("access-control-allow-origin"),
    "app://gesturelink"
  );
  assert.equal(
    untrustedResponse.headers.get("access-control-allow-origin"),
    null
  );
});
