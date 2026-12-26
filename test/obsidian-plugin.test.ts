import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { scopeCss, scopeSelector } from "../extras/obsidian-plugin/scope-css.ts";
import { notePathFromLink, resolveExternalLink } from "../extras/obsidian-plugin/src/logic.ts";
import { findNode, isRecent, projectOfPlugin, readProject, searchProject } from "../extras/obsidian-plugin/src/project.ts";
import { isLocal, serverEnvironment } from "../extras/obsidian-plugin/src/server.ts";

test("plugin: obsidian:// links of this vault become note paths, others stay outside", () => {
  const link = "obsidian://open?vault=vault&file=%C3%89cole%2F2%C3%A8me%20ann%C3%A9e%2FM295%20Back-End%2FS%C3%A9quence%206";
  assert.equal(notePathFromLink(link, "vault"), "École/2ème année/M295 Back-End/Séquence 6");
  assert.equal(notePathFromLink(link, "other-vault"), null);
  assert.equal(notePathFromLink("obsidian://open?vault=vault", "vault"), null);
  assert.equal(notePathFromLink("https://drive.google.com/x", "vault"), null);
  assert.equal(notePathFromLink("http://127.0.0.1:4321", "vault"), null);
});

test("plugin: links other than notes open outside Obsidian", () => {
  assert.equal(resolveExternalLink("https://drive.google.com/x", "http://127.0.0.1:4321"), "https://drive.google.com/x");
  assert.equal(resolveExternalLink("/api/google/connect", "http://127.0.0.1:4321"), "http://127.0.0.1:4321/api/google/connect");
  assert.equal(resolveExternalLink("#school", "http://127.0.0.1:4321"), null);
});
test("plugin: the web stylesheet is scoped to the Cockpit tab", () => {
  const css = `/* comment */
:root { --a: 1; }
html, body, #root { height: 100%; }
body.dark .x { color: red; }
* { box-sizing: border-box; }
.card, .panel > a:not(.b, .c) { width: min(940px, 74vw); height: 50vh; }
@keyframes spin { to { transform: rotate(1turn); } }
@media (max-width: 760px) { .card { width: 100%; } }
@media (prefers-reduced-motion: reduce) { .card { animation: none; } }`;
  const out = scopeCss(css, ".app");
  assert.match(out, /^\.app \{ --a: 1; \}/m);
  assert.match(out, /^\.app,\n\.app,\n\.app \{ height: 100%; \}/m);
  assert.match(out, /^\.app\.dark \.x \{/m);
  assert.match(out, /^\.app \* \{ box-sizing/m);
  assert.match(out, /^\.app \.card,\n\.app \.panel > a:not\(\.b, \.c\) \{ width: min\(940px, 74cqw\); height: 50cqh; \}/m);
  assert.match(out, /@keyframes spin \{ to \{ transform: rotate\(1turn\); \} \}/);
  assert.match(out, /@container \(max-width: 760px\) \{\n\.app \.card \{ width: 100%; \}\n\}/);
  assert.match(out, /@media \(prefers-reduced-motion: reduce\) \{\n\.app \.card \{/);
  assert.ok(!out.includes("comment"));
  assert.equal(scopeSelector(":root-x", ".app"), ".app :root-x");
  assert.match(scopeCss(".a { height: calc(100dvh - 24px); width: 50vw; }", ".x"), /calc\(100cqh - 24px\).*50cqw/s);
});

/** Temporary folders with copies of the project; removed at the end. */
function disk(run: (root: string, project: (path: string, files?: string[]) => string) => Promise<void>) {
  return async () => {
    const root = mkdtempSync(join(tmpdir(), "cockpit-disk-"));
    const project = (path: string, files: string[] = ["server/modules/index.ts"]) => {
      const folder = join(root, path);
      mkdirSync(join(folder, "server", "modules"), { recursive: true });
      writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "cockpit" }));
      for (const file of ["server/main.ts", ...files]) writeFileSync(join(folder, file), "");
      return folder;
    };
    try {
      await run(root, project);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
}

test(
  "plugin: finds the project wherever it was cloned",
  disk(async (root, project) => {
    assert.equal(await searchProject([root]), null);
    const other = join(root, "other");
    mkdirSync(other);
    writeFileSync(join(other, "package.json"), JSON.stringify({ name: "something-else" }));
    const folder = project("Documents/dev/my-cockpit");
    assert.deepEqual(await searchProject([root]), { folder, configured: false, current: true });
    assert.equal((await readProject(other)) ?? null, null);
  }),
);

test(
  "plugin: a copy already set up wins, then an up-to-date one; vault, hidden folders and packages are skipped",
  disk(async (root, project) => {
    project("vault/copy");
    project(".cache/copy");
    project("site/node_modules/cockpit");
    const vault = join(root, "vault");
    assert.equal(await searchProject([root], [vault]), null);
    project("old", []);
    assert.equal((await searchProject([root], [vault]))?.current, false);
    const recent = project("code/recent");
    assert.equal((await searchProject([root], [vault]))?.folder, recent);
    const configured = project("a/b/configured", ["server/modules/index.ts", "cockpit.config.json"]);
    assert.equal((await searchProject([root], [vault]))?.folder, configured);
  }),
);

test(
  "plugin: installed as a link, it knows its own project",
  { skip: process.platform === "win32" && "links need a special right on Windows" },
  disk(async (root, project) => {
    const folder = project("cockpit");
    const dist = join(folder, "extras/obsidian-plugin/dist");
    mkdirSync(dist, { recursive: true });
    symlinkSync(dist, join(root, "link"));
    assert.equal((await projectOfPlugin(join(root, "link")))?.folder, folder);
    assert.equal(await projectOfPlugin(root), null);
    assert.equal(await projectOfPlugin(join(root, "missing")), null);
  }),
);

test("plugin: finds a Node recent enough", async () => {
  assert.equal(await findNode(["no-such-program"]), null);
  assert.equal((await findNode(["no-such-program", process.execPath]))?.version, process.versions.node);
  assert.ok(isRecent("24.0.0") && isRecent("26.13.1") && !isRecent("22.20.0"));
});

test("plugin: only starts a server on this computer, with the open vault when nothing is configured", () => {
  assert.ok(isLocal("http://127.0.0.1:4321") && isLocal("http://localhost:4321"));
  assert.ok(!isLocal("https://cockpit.example.net") && !isLocal("nonsense"));
  const project = { folder: "/p", configured: false, current: true };
  assert.deepEqual(serverEnvironment(project, "http://127.0.0.1:4400", "/v", ["Travail", "Archives"]), {
    COCKPIT_EXIT_WITH_PARENT: "1",
    COCKPIT_PORT: "4400",
    COCKPIT_VAULT: "/v",
    COCKPIT_EXCLUDED: "Travail|Archives",
  });
  assert.equal("COCKPIT_VAULT" in serverEnvironment({ ...project, configured: true }, "http://127.0.0.1:4321", "/v", []), false);
});
