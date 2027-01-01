import test from "node:test";
import assert from "node:assert/strict";
import { normalize, compare, rowsFromJSON } from "./logic.js";
test("HAR excludes URL credentials and query", () =>
  assert.equal(
    rowsFromJSON({
      log: {
        entries: [
          {
            request: { url: "https://user@example.org/x?q=1" },
            response: { status: 200, content: { size: 20 } },
          },
        ],
      },
    })[0].resource,
    "example.org/x",
  ));
test("pair repeated requests in order", () => {
  let r = normalize({ path: "a", bytes: 11 });
  assert.equal(compare([r], [r, r])[0].delta, 11);
});
test("unknown stays unknown", () =>
  assert.equal(
    compare([normalize({ url: "a" })], [normalize({ url: "a" })])[0].delta,
    null,
  ));
import { address, publicIP, api } from "./capture.mjs";
test("domain entry and private destination checks", () => {
  assert.equal(address("example.org").href, "https://example.org/");
  for (const s of [
    "http://127.0.0.1",
    "http://[::1]",
    "http://localhost",
    "https://user@example.org",
    "https://example.org:9090",
    "file:///etc",
  ])
    assert.throws(() => address(s));
  assert.equal(publicIP("10.0.0.1"), false);
  assert.equal(publicIP("169.254.169.254"), false);
});
test("foreign origin cannot invoke capture", async () => {
  let code;
  await api(
    {
      method: "POST",
      url: "/api/capture",
      headers: { origin: "https://example.org" },
    },
    {
      writeHead(c) {
        code = c;
      },
      end() {},
    },
    () => assert.fail(),
  );
  assert.equal(code, 403);
});
