// Builds the Obsidian plugin: extras/obsidian-plugin/dist/{main.js, styles.css, manifest.json}.
// CommonJS bundle (what Obsidian loads), React included, fonts inlined in the CSS (works offline).
import { copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "dist");

export default defineConfig({
  root: here,
  plugins: [
    react(),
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
