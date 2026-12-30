import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const pkg = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "./package.json"), "utf-8"),
) as { version?: string };
const archive = path.resolve(__dirname, "public/downloads/MarkovAgent-macos-arm64.zip");
const sizeMB = (fs.statSync(archive).size / 1e6).toFixed(1);
function macVersion() {
  try {
    const info = execFileSync("unzip", ["-p", archive, "MarkovAgent.app/Contents/Info.plist"], { encoding: "utf8" });
    return info.match(/<key>CFBundleShortVersionString<\/key>\s*<string>([\d.]+)<\/string>/)?.[1];
  } catch {
    // Builds without unzip still show the actual file size.
    return undefined;
  }
}
const now = new Date();
const buildDate = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, "0"),
  String(now.getDate()).padStart(2, "0"),
].join(".");

// Keep the original public URLs working for tabs from older deployments.
// New pages get self-contained SVGs and immutable, content-addressed PNGs.
const artDir = path.resolve(__dirname, "public/landing");
const art: Record<string, string> = {};
const orbits = new Map<string, Buffer>();
for (const name of fs.readdirSync(artDir)) {
  if (!/\.(svg|png)$/.test(name)) continue;
  const bytes = fs.readFileSync(path.join(artDir, name));
  if (name.endsWith(".svg")) {
    art[name] = "data:image/svg+xml;base64," + bytes.toString("base64");
  } else {
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
    const fileName = "assets/orbit-" + hash + ".png";
    orbits.set(fileName, bytes);
    art[name] = "/" + fileName;
  }
}

let bootEnv: Record<string, string> = {};
export default defineConfig({
  plugins: [react(), {
    name: "early-startup-diagnostics",
    configResolved(config) { bootEnv = config.env; },
    transformIndexHtml(_html, { bundle }) {
      const env = bootEnv;
      if (!bundle || env.VITE_PRODUCT_ANALYTICS_ENABLED !== "true" || !env.VITE_SENTRY_DSN?.trim()) return;
      const dsn = new URL(env.VITE_SENTRY_DSN.trim());
      if (dsn.protocol !== "https:" || !/^[a-f0-9]+$/i.test(dsn.username) ||
          !/^\/\d+$/.test(dsn.pathname) || dsn.password) return;
      const config = {
        endpoint: dsn.origin + "/api" + dsn.pathname + "/envelope/?sentry_version=7&sentry_key=" + dsn.username,
        environment: env.VITE_SENTRY_ENVIRONMENT || "production",
        release: env.VITE_SENTRY_RELEASE || "markov-web@" + pkg.version,
      };
      const script = fs.readFileSync(path.resolve(__dirname, "src/observability/boot.js"), "utf8");
      return [{
        tag: "script", injectTo: "head",
        children: script.replace("__BOOT_CONFIG__", () => JSON.stringify(config).replaceAll("<", "\\u003c")),
      }];
    },
  }, {
    name: "console-preload",
    transformIndexHtml(_html, { bundle }) {
      if (!bundle) return;
      // Start the console's static imports with the entry script, without making
      // anonymous visitors to the landing page download the application.
      const entry = Object.values(bundle).find(
        chunk => chunk.type === "chunk" && chunk.name === "console",
      );
      if (!entry || entry.type !== "chunk") return;
      const routes = Object.values(bundle).find(
        chunk => chunk.type === "chunk" && chunk.name === "AppRoutes",
      );
      const app = Object.values(bundle).find(
        chunk => chunk.type === "chunk" && chunk.name === "App",
      );
      function importsFor(file: string, seen = new Set<string>()) {
        if (seen.has(file)) return seen;
        const chunk = bundle?.[file];
        if (chunk?.type === "chunk") {
          seen.add(file);
          for (const dep of chunk.imports) importsFor(dep, seen);
          for (const css of chunk.viteMetadata?.importedCss ?? []) seen.add(css);
        }
        return seen;
      }
      const files = importsFor(entry.fileName);
      const signedIn = app ? Array.from(importsFor(app.fileName)).filter(file => !files.has(file)) : [];
      if (routes) signedIn.push(routes.fileName);
      return [{
        tag: "script",
        injectTo: "head",
        children: `if (location.pathname !== "/welcome" && (location.pathname !== "/" ||
          /^(app|console|cloud)\\./.test(location.hostname))) {
          const files = ${JSON.stringify([...files])};
          try {
            if (JSON.parse(localStorage.getItem("ta-auth") || "{}").state?.token) {
              files.push(...${JSON.stringify(signedIn)});
            }
          } catch {}
          for (const file of files) {
            const href = "/" + file;
            if (document.querySelector('link[rel="modulepreload"][href="' + href + '"]')) continue;
            const link = document.createElement("link");
            if (file.endsWith(".css")) {
              link.rel = "preload";
              link.as = "style";
            } else link.rel = "modulepreload";
            link.crossOrigin = "anonymous";
            link.href = href;
            document.head.appendChild(link);
          }
        }`,
      }];
    },
  }, {
    name: "release-manifest",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "markov-release.json",
        source: JSON.stringify({ version: pkg.version }),
      });
    },
  }, {
    name: "landing-art",
    generateBundle() {
      for (const [fileName, source] of orbits) {
        this.emitFile({ type: "asset", fileName, source });
      }
    },
  }],
  define: {
    __LANDING_ART__: JSON.stringify(art),
    __MAC_DOWNLOAD__: JSON.stringify({ sizeMB, version: macVersion() }),
    __APP_VERSION__: JSON.stringify(pkg.version ?? "0.14.0"),
    __APP_BUILD__: JSON.stringify(buildDate),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, "/");
          if (!norm.includes("/node_modules/")) return undefined;

          if (norm.endsWith(".css")) return undefined;
          if (norm.includes("/node_modules/@sentry/")) {
            return "vendor-sentry";
          }
          if (
            norm.includes("/node_modules/@monaco-editor/") ||
            norm.includes("/node_modules/monaco-editor/")
          ) {
            return "vendor-monaco";
          }
          if (
            norm.includes("/node_modules/apexcharts/") ||
            norm.includes("/node_modules/react-apexcharts/")
          ) {
            return "vendor-apexcharts";
          }
          if (norm.includes("/node_modules/@xyflow/")) {
            return "vendor-xyflow";
          }
          if (
            norm.includes("/node_modules/cytoscape") ||
            norm.includes("/node_modules/dagre")
          ) {
            return "vendor-cytoscape";
          }
          if (
            norm.includes("/node_modules/vis-network") ||
            norm.includes("/node_modules/vis-data") ||
            norm.includes("/node_modules/vis-util") ||
            norm.includes("/node_modules/hammerjs") ||
            norm.includes("/node_modules/keycharm")
          ) {
            return "vendor-vis";
          }
          if (
            norm.includes("/node_modules/react-markdown") ||
            norm.includes("/node_modules/remark-") ||
            norm.includes("/node_modules/rehype-") ||
            norm.includes("/node_modules/unified") ||
            norm.includes("/node_modules/micromark") ||
            norm.includes("/node_modules/mdast-") ||
            norm.includes("/node_modules/hast-") ||
            norm.includes("/node_modules/unist-") ||
            norm.includes("/node_modules/vfile")
          ) {
            return "vendor-markdown";
          }
          // Keep Ant components with their consumers. A single Ant chunk makes
          // the public login download every table, editor and administration widget.
          if (
            norm.includes("/node_modules/react/") ||
            norm.includes("/node_modules/react-dom/") ||
            norm.includes("/node_modules/use-sync-external-store/") ||
            norm.includes("/node_modules/scheduler/")
          ) {
            return "vendor-react";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
  },
});
