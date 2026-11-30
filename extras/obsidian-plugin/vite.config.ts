// Builds the Obsidian plugin: extras/obsidian-plugin/dist/{main.js, styles.css, manifest.json}.
// CommonJS bundle (what Obsidian loads), React and the web interface included, fonts inlined in the CSS (works offline).
import { copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { HOLOGRAM_COLORS, recolor, scopeCss } from "./scope-css.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "dist");
const webStylesheet = join(here, "../../src/styles.css");

export default defineConfig({
  root: here,
  plugins: [
    react(),
    // The stylesheet of the web interface only applies inside the Cockpit tab
    {
      name: "scope-web-css",
      enforce: "pre",
      transform: (code, id) => (id.split("?")[0] === webStylesheet ? recolor(scopeCss(code, ".cockpit-app"), HOLOGRAM_COLORS) : null),
    },
    { name: "copy-manifest", closeBundle: () => copyFileSync(join(here, "manifest.json"), join(outDir, "manifest.json")) },
  ],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir,
    emptyOutDir: true,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    minify: true,
    lib: { entry: join(here, "src/main.ts"), formats: ["cjs"], fileName: () => "main.js" },
    rollupOptions: {
      external: ["obsidian", "electron", /^@codemirror\//, /^@lezer\//],
      output: { exports: "default", assetFileNames: "styles.css" },
    },
  },
});
