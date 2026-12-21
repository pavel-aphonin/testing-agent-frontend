import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, mergeConfig } from "vite";
import base from "./vite.config";

// Standalone public origin. Never bundle the console or copy unrelated public files.
export default mergeConfig(base, defineConfig({
  build: { outDir: "build/landing", copyPublicDir: false },
  define: {
    "import.meta.env.VITE_API_BASE_URL": JSON.stringify("https://api.markovagent.app"),
  },
  plugins: [{
    name: "standalone-landing",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        const entry = 'src="/src/main.tsx"';
        if (!html.includes(entry)) throw new Error("Missing public entry point");
        return html.replace(entry, 'src="/src/publicSite.tsx"');
      },
    },
    generateBundle() {
      for (const fileName of ["markov.svg", "downloads/MarkovAgent-macos-arm64.zip"]) {
        const source = readFileSync(resolve(__dirname, "public", fileName));
        this.emitFile({ type: "asset", fileName, source });
      }
    },
  }],
}));
