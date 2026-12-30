import assert from "node:assert/strict";
import test from "node:test";
import { safeEvent } from "../src/observability/sentry.ts";

test("keep source position but no free text, credentials or path IDs", () => {
  globalThis.location = { pathname: "/runs/CANARY" };
  const event = safeEvent({
    request: { url: "?token=CANARY" }, user: { email: "CANARY" },
    tags: { source: "CANARY" }, extra: { name: "CANARY" },
    release: "markov-web@test", breadcrumbs: [{ message: "CANARY" }],
    exception: { values: [{ type: "TypeError", value: "CANARY", stacktrace: { frames: [
      { filename: "https://example.org/assets/main-QA.js?token=CANARY", lineno: 15, colno: 4 },
      { filename: "https://example.org/runs/CANARY" },
    ] } }] },
  });
  assert.equal(event.tags.screen, "runs");
  assert.equal(event.tags.source, "browser");
  assert.equal(event.release, "markov-web@test");
  assert.equal(event.exception.values[0].stacktrace.frames.length, 1);
  assert.equal(event.exception.values[0].stacktrace.frames[0].lineno, 15);
  assert(!JSON.stringify(event).includes("CANARY"));
  assert.equal(safeEvent({message:"CANARY"}), null);
  delete globalThis.location;
});

test("Sentry screen labels discard user-defined segments", () => {
  for (const [pathname, label] of [
    ["/runs/CANARY/results","results"], ["/admin/byok/CANARY","admin_byok"],
    ["/profile/CANARY","profile"], ["/CANARY","other"],
  ]) {
    globalThis.location = { pathname };
    const result = safeEvent({exception:{values:[{type:"Error",value:"CANARY"}]}});
    assert.equal(result.tags.screen, label);
    assert(!JSON.stringify(result).includes("CANARY"));
  }
  delete globalThis.location;
});
