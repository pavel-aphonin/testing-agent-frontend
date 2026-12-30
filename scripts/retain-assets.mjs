import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const origin = "https://app.markovagent.app/";
const filePattern = /^assets\/[\w-]+-[\w-]{8}\.(?:js|css)$/;
const hash = data => createHash("sha256").update(data).digest("hex");

async function download(name) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(origin + name, { redirect:"error", cache:"no-store", signal:AbortSignal.timeout(15000) });
      assert.equal(r.status, 200, "Cannot retrieve " + name);
      assert(!/html/i.test(r.headers.get("content-type") || ""), "Unexpected SPA fallback");
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i >= 2) throw e;
      await delay(500 * (i+1));
    }
  }
}

// A release publishes only its OWN inventory. Copy one previous generation,
// never recurse into its retained files or let an old filename overwrite a new one.
export async function retain(previous, dist = "dist", get = download) {
  const current = {};
  for (const entry of (await readdir(dist + "/assets")).sort()) {
    const name = "assets/" + entry;
    if (!/\.(js|css)$/.test(entry)) continue;
    assert.match(name, filePattern);
    current[name] = hash(await readFile(dist + "/" + name));
  }
  assert(Object.keys(current).length && Object.keys(previous).length);
  const pending = Object.entries(previous);
  for (const [name, digest] of pending) {
    assert.match(name, filePattern);
    assert.match(digest, /^[0-9a-f]{64}$/);
    if (current[name]) assert.equal(current[name], digest, "Asset collision: " + name);
  }
  await Promise.all(Array.from({length:6}, async () => {
    while (pending.length) {
      const [name, digest] = pending.pop();
      if (current[name]) continue;
      const bytes = await get(name);
      assert.equal(hash(bytes), digest, "Digest mismatch: " + name);
      await writeFile(dist + "/" + name, bytes, { flag:"wx" });
    }
  }));
  return current;
}

export async function carryProductionAssets(version) {
  const live = JSON.parse(await download("markov-release.json"));
  // Keep tabs opened before the two back-to-back rollout builds working.
  // Subsequent releases use only the published inventory of their predecessor.
  const bootstrap = ["0.17.11", "0.17.12"].includes(live.version)
    ? JSON.parse(await readFile(new URL("./assets-0.17.11.json", import.meta.url))) : {};
  if (live.version !== "0.17.11") assert(live.assets && Object.keys(live.assets).length);
  const previous = { ...bootstrap, ...live.assets };
  const assets = await retain(previous);
  await writeFile("dist/markov-release.json", JSON.stringify({version, assets}));
  console.log("Verified previous static files:", Object.keys(previous).length);
}
