import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { retain } from "./retain-assets.mjs";

test("old pages and lazy chunks keep working across one deployment", async t => {
  const dir = await mkdtemp(join(tmpdir(),"markov-retain-"));
  t.after(() => rm(dir,{recursive:true,force:true}));
  await mkdir(dir+"/assets");
  const current = "assets/entry-aB3456_9.js", old = "assets/entry-98765432.js";
  const digest = createHash("sha256").update("old").digest("hex");
  await writeFile(dir+"/"+current, "new");
  await assert.rejects(retain({"assets/../escape.js":digest},dir));
  await assert.rejects(retain({[current]:digest},dir),/collision/);
  await assert.rejects(retain({[old]:digest},dir,async () => "<html>"),/mismatch/);
  const result = await retain({[old]:digest,"assets/style-98765432.css":digest},dir,async () => "old");
  assert.deepEqual(Object.keys(result),[current]);
  assert.equal(await readFile(dir+"/"+current,"utf8"),"new");
  assert.equal(await readFile(dir+"/"+old,"utf8"),"old");
});
