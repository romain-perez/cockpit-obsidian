// Builds the Obsidian plugin: extras/obsidian-plugin/dist/{main.js, styles.css, manifest.json}.
// CommonJS bundle (what Obsidian loads), React and the interface included, fonts inlined in the CSS (works offline).
import { copyFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { scopeCss } from "./scope-css.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "dist");
const webStylesheets = ["styles.css", "theme.css"].map((name) => join(here, "../../src", name));

export default defineConfig({
  root: here,
  plugins: [
    react(),
    // The stylesheets of the interface only apply inside the Cockpit tab
    {
      name: "scope-web-css",
      enforce: "pre",
      transform: (code, id) => (webStylesheets.includes(normalize(id.split("?")[0])) ? scopeCss(code, ".cockpit-app") : null),
    },
    { name: "copy-manifest", closeBundle: () => copyFileSync(join(here, "manifest.json"), join(outDir, "manifest.json")) },
  ],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir,
    emptyOutDir: false, // Obsidian keeps the settings of the plugin there (data.json)
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    minify: true,
    lib: { entry: join(here, "src/main.ts"), formats: ["cjs"], fileName: () => "main.js" },
    rollupOptions: {
      external: ["obsidian", "electron", /^@codemirror\//, /^@lezer\//, /^node:/],
      output: { exports: "default", assetFileNames: "styles.css" },
    },
  },
});
