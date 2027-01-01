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
