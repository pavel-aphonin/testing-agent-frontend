import test from "node:test";
import assert from "node:assert/strict";
import { liveVersion, validatePackage, validateProduction } from "./production-release.mjs";

const published = { version: "0.17.10", locales: ["ru", "en"] };
test("accept numeric upgrade only with both published translations", () => {
  const { version } = published;
  validateProduction(version, "0.17.9", published);
  for (const old of [version, "0.18.0", "1.0.0", "", "0.17.09", undefined]) {
    assert.throws(() => validateProduction(version, old, published));
  }
  for (const locales of [["ru"], ["en"], [], undefined, "ru,en"]) {
    assert.throws(() => validateProduction(version, "0.17.9", { version, locales }));
  }
  assert.throws(() => validateProduction("0.17.11", "0.17.9", published));
});
test("reject a stale root or top-level lock version", () => {
  const { version } = published;
  for (const [top, root] of [[version, "0.17.9"], ["0.17.9", version]]) {
    assert.throws(() => validatePackage(version, { version: top, packages: { "": { version: root } } }));
  }
});
test("never treat a generic HTML fallback as a previous deployment", () => {
  assert.equal(liveVersion('{"version":"0.17.5"}', "0.17.6"), "0.17.5");
  assert.throws(() => liveVersion("<html></html>", "0.17.5"));
  assert.throws(() => liveVersion('src="/assets/index-CEl2IMiC.js"', "0.17.6"));
});
