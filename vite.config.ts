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

export default defineConfig({
  plugins: [react()],
  define: {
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
          if (
            norm.includes("/node_modules/antd/") ||
            norm.includes("/node_modules/@ant-design/") ||
            norm.includes("/node_modules/@rc-component/") ||
            norm.includes("/node_modules/rc-")
          ) {
            return "vendor-antd";
          }
          if (
            norm.includes("/node_modules/react/") ||
            norm.includes("/node_modules/react-dom/") ||
            norm.includes("/node_modules/react-router") ||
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
