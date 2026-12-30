import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../src/observability/boot.js", import.meta.url), "utf8");
function simulate(navigator = {}, fail = false) {
  const sent = [], window = new EventTarget();
  vm.runInNewContext(source, {
    navigator, window, crypto, performance, location: { pathname: "/CANARY" },
    __BOOT_CONFIG__: {endpoint:"https://localhost", release:"test", environment:"local"},
    fetch(_, init) { sent.push(init); return Promise.resolve(); }
  });
  window.dispatchEvent(new Event(fail ? "ta:boot-error" : "ta:boot-slow"));
  window.dispatchEvent(new Event("ta:boot-slow"));
  return sent;
}
test("early startup diagnostics run without modules and report once", () => {
  for (const fail of [true,false]) {
    const requests = simulate({}, fail);
    assert.equal(requests.length, 1);
    const {body,credentials,referrerPolicy} = requests[0];
    assert.equal(credentials, "omit");
    assert.equal(referrerPolicy, "no-referrer");
    assert(!body.includes("CANARY"));
    const [header, type, event] = body.split("\n").map(JSON.parse);
    assert.equal(header.event_id, event.event_id);
    assert.equal(type.type,"transaction");
    assert.equal(event.transaction,fail ? "startup_failed" : "startup_timeout");
  }
});
test("startup observer respects privacy signals", () => {
  assert.deepEqual(simulate({doNotTrack:"1"}), []);
  assert.deepEqual(simulate({globalPrivacyControl:true}), []);
});
