import assert from "node:assert/strict";
import test from "node:test";
import { readPromoAttribution } from "../src/pages/landing/attribution.ts";

const link = new URLSearchParams({
  utm_campaign: "markov_vertical", utm_medium: "social", utm_source: "youtube",
  utm_content: "ru-b",
});

test("keep the video variant when the landing language changes, discard unrelated fields", () => {
  const search = "?lang=en&theme=system&extra=ignored&" + link;
  assert.deepEqual(readPromoAttribution(search), Object.fromEntries(link));
  assert.equal(readPromoAttribution("?lang=ru"), undefined);
});

test("the original kit has a variant but no platform", () => {
  const legacy = new URLSearchParams(link);
  legacy.delete("utm_source");
  assert.equal(readPromoAttribution(legacy.toString()).utm_source, "unknown");
});

test("shared QR codes are separate from A and B", () => {
  const qr = {utm_campaign:"markov_vertical",utm_content:"en-qr",utm_medium:"qr",utm_source:"qr"};
  assert.deepEqual(readPromoAttribution(new URLSearchParams(qr).toString()), qr);
  for (const patch of [{utm_content:"ru-a"}, {utm_medium:"social"}, {utm_source:"vk"}]) {
    assert.equal(readPromoAttribution(new URLSearchParams({...qr, ...patch}).toString()), undefined);
  }
});

test("duplicates, invalid sources and unknown campaigns do not break an ordinary request", () => {
  for (const query of [link+"&utm_content=ru-a", link.toString().replace("youtube","user%40example.org"),
    link.toString().replace("ru-b","en-c"),link.toString().replace("markov_vertical","other")]) {
    assert.equal(readPromoAttribution(query), undefined);
  }
});
