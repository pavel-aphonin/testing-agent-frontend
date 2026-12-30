import test from "node:test";
import assert from "node:assert/strict";
import { validatePackage, validateProduction } from "./production-release.mjs";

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
test("reject missing or invalid API proof", () => {
  for (const proof of [undefined, null, {}, { version: published.version }]) {
    assert.throws(() => validateProduction(published.version, "0.17.9", proof));
  }
});
