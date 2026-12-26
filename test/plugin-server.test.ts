// The Obsidian plugin on a computer without configuration: finds the project, starts its server, stops it.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { ServerConnection, type LocalChoices } from "../extras/obsidian-plugin/src/server.ts";

const freePort = () =>
  new Promise<number>((done) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => done(port));
    });
  });

test("plugin: starts the server of the project with the open vault, and stops it", { timeout: 60_000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), "cockpit-plugin-"));
  const project = join(root, "project");
  const vault = join(root, "vault");
  for (const part of ["server", "shared", "package.json"])
    cpSync(resolve(import.meta.dirname, "..", part), join(project, part), { recursive: true });
  for (const [folder, text] of [
    ["Notes", "# Lisible\n\nmarmotte"],
    ["Travail", "# Secret\n\nmarmotte"],
  ]) {
    mkdirSync(join(vault, folder), { recursive: true });
    writeFileSync(join(vault, folder, "note.md"), text);
  }
  const url = `http://127.0.0.1:${await freePort()}`;
  let choices: LocalChoices = { folder: project };
  const server = new ServerConnection({
    serverUrl: () => url,
    ping: async () => {
      const response = await fetch(`${url}/api/config`);
      return { status: response.status, config: await response.json() };
    },
    vaultFolder: vault,
    pluginFolder: join(vault, "plugin"),
    load: () => choices,
    save: (next) => (choices = next),
  });
  try {
    await server.connect();
    assert.equal(server.state.phase, "ready", JSON.stringify(server.state));
    await server.start(["Travail"]);
    assert.equal(server.state.phase, "online", JSON.stringify(server.state));
    assert.deepEqual(choices, { folder: project, excluded: ["Travail"], autoStart: true });
    const found = (await (await fetch(`${url}/api/search?q=marmotte`)).json()) as { path: string }[];
    assert.deepEqual(
      found.map((note) => note.path),
      ["Notes/note.md"],
    );
  } finally {
    server.stop();
    for (let i = 0; i < 50; i++) {
      const alive = await fetch(url).then(
        () => true,
        () => false,
      );
      if (!alive) break;
      await new Promise((done) => setTimeout(done, 100));
    }
  }
  await assert.rejects(fetch(url));
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});
