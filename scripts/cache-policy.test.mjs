import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const {headers} = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url)));
const policy = path => headers.filter(rule => new RegExp("^" + rule.source + "$").test(path))
  .flatMap(rule => rule.headers.filter(h => h.key === "Cache-Control").map(h => h.value));

test("only the static sign-in and dashboard shells get a short browser lifetime", () => {
  for (const path of ["/login", "/dashboard"]) {
    assert.deepEqual(policy(path), ["public, max-age=60, must-revalidate"]);
  }
  for (const path of ["/markov-release.json", "/index.html", "/dashboard/detail", "/login/reset",
    "/profile", "/runs/123", "/api/session", "/login2", "/"]) {
    assert.deepEqual(policy(path), ["no-store"], path);
  }
  assert.deepEqual(policy("/assets/main-abcdefgh.js"), ["public, max-age=31536000, immutable"]);
});
