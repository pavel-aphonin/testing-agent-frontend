import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

function parts(version) {
  assert.equal(typeof version, "string", "Missing release version");
  assert.match(version, /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/, "Expected a numeric release version");
  return version.split(".").map(BigInt);
}

export function validatePackage(version, lock) {
  parts(version);
  assert.equal(lock.version, version, "Lockfile version differs");
  assert.equal(lock.packages[""].version, version, "Lockfile root version differs");
}

export function validateProduction(version, liveWeb, published) {
  const current = parts(liveWeb);
  const candidate = parts(version);
  const change = candidate.findIndex((number, index) => number !== current[index]);
  assert.ok(change >= 0 && candidate[change] > current[change],
    "Web release " + version + " must be newer than production " + liveWeb);
  assert.equal(published.version, version, "Publish the matching API release first");
  for (const lang of ["ru", "en"]) {
    assert.ok(Array.isArray(published.locales) && published.locales.includes(lang),
      "Missing published release notes in " + lang);
  }
}

export function liveVersion(text, candidate) {
  // The last version before the manifest was introduced. Unknown HTML always fails.
  if (candidate === "0.17.5" && text.includes('src="/assets/index-CEl2IMiC.js"')) return "0.17.4";
  return JSON.parse(text).version;
}

async function get(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error(url + " returned " + response.status);
      return await response.text();
    } catch (error) {
      if (attempt >= 2) throw error;
      await delay(1000 * (attempt + 1));
    }
  }
}

export async function checkProduction() {
  const read = path => JSON.parse(readFileSync(path, "utf8"));
  const { version } = read("package.json");
  validatePackage(version, read("package-lock.json"));
  if (["development", "preview"].includes(process.env.VERCEL_ENV)) return;
  const [web, api] = await Promise.all([
    get("https://app.markovagent.app/markov-release.json"),
    get("https://api.markovagent.app/api/release-notes/current-metadata"),
  ]);
  validateProduction(version, liveVersion(web, version), JSON.parse(api));
  console.log("Release gate passed for web " + version + " (ru, en)");
}
