import { checkProduction } from "./production-release.mjs";

await checkProduction();

if (process.env.VERCEL_ENV === "production") {
  const { carryProductionAssets } = await import("./retain-assets.mjs");
  const { readFileSync } = await import("node:fs");
  const { version } = JSON.parse(readFileSync("package.json","utf8"));
  await carryProductionAssets(version);
}
