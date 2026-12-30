// Run from the platform checkout before publishing the web app.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(file, "utf8");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const { version } = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));
assert.equal(lock.version, version, "package-lock.json has a different version");
assert.equal(lock.packages[""].version, version, "Lockfile root version differs");

const backend = read("../testing-agent-backend/pyproject.toml");
assert.equal(backend.match(/^version\s*=\s*"([^"]+)"/m)?.[1], version, "API version differs");
const changelog = read("../CHANGELOG.md");
assert.equal(changelog.match(/^## \[([\d.]+)\]/m)?.[1], version, "Missing CHANGELOG entry");

// A hotfix can leave every manifest in agreement but still ship under an old number.
const lastBump = git("log", "-1", "--format=%H", "-G", '^  "version":', "--", "package.json");
assert.ok(lastBump, "Run this check in a checkout with version history");
const prior = JSON.parse(git("show", lastBump + ":package.json")).version;
if (prior === version) {
  const changed = git("diff", "--name-only", lastBump, "--", "src", "public", "index.html");
  assert.equal(changed, "", "Web changes since the last version bump need a release entry");
}
console.log("Release " + version + " matches the web package, API and CHANGELOG.");
