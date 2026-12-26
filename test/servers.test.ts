// Servers: report shown by the interface, access to Jarvis, actions allowed.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildConfig, ConfigError } from "../server/config.ts";
import { HttpError, sendText } from "../server/core/http.ts";
import { ModuleRegistry } from "../server/core/registry.ts";
import { serversModule } from "../server/modules/servers/index.ts";
import { buildReport, unreachable } from "../server/modules/servers/report.ts";
import type { ServersData } from "../shared/types.ts";
import { failures, summary } from "../shared/servers-summary.ts";
import { duration, moment, period } from "../src/servers/time.ts";
import { createTestVault } from "./helpers.ts";

const NOW = 1_800_000_000;
const settings = {
  siteUrl: "https://example.org",
  machines: { board: { name: "Pi", model: "Raspberry Pi" }, laptop: { name: "Portable" } },
  services: [
    { machine: "board", container: "^dns$", name: "DNS", restart: "dns" },
    { machine: "laptop", container: "^docs-web-\\d$", name: "Documents", restart: "docs" },
    { machine: "laptop", container: "^game$", name: "Jeu", link: "http://192.0.2.1:8090" },
  ],
};
const servers = buildConfig({ vault: { path: tmpdir() }, servers: settings }).config.servers;
const status = {
  checked: NOW - 60,
  network: true,
  site: true,
  laptop: {
    online: true,
    last_seen: NOW - 60,
    battery: 15,
    plugged: false,
    temperature: 45,
    disk_percent: 60,
    disk_free_gb: 94,
    uptime: 800_000,
    containers: ["docs-web-1", "database"],
    backups: { laptop: { last: NOW - 3600, ok: true }, board: { last: null, ok: false } },
  },
  board: {
    temperature: 75,
    memory_used_mb: 1362,
    memory_total_mb: 8062,
    disk_percent: 8,
    disk_free_gb: 111,
    uptime: 600,
    containers: ["dns"],
  },
};
const report = (changes: object = {}, alerts: unknown = []) => buildReport({ status: { ...status, ...changes }, alerts }, servers, NOW);

test("servers: machines, gauges and services", () => {
  const { machines, backups, stale, site } = report();
  assert.deepEqual(
    machines.map((m) => [m.name, m.model, m.online]),
    [
      ["Pi", "Raspberry Pi", true],
      ["Portable", "", true],
    ],
  );
  assert.deepEqual(
    machines[0].gauges.map((g) => [g.name, g.value, g.percent, g.high]),
    [
      ["Température", "75 °C", 100, true],
      ["Mémoire", "1,4 sur 8 Go", 17, false],
      ["Disque", "111 Go libres", 8, false],
    ],
  );
  assert.deepEqual(machines[1].gauges.map((g) => [g.id, g.high])[0], ["battery", true]); // low and unplugged
  assert.equal(machines[1].gauges[1].high, false); // 45 °C is nothing for a laptop
  assert.deepEqual(
    machines[1].services.map((s) => [s.name, s.running, s.restart]),
    [
      ["Documents", true, "docs"],
      ["Jeu", false, null],
    ],
  );
  assert.deepEqual(machines[1].others, ["database"]);
  assert.deepEqual(backups, [
    { id: "laptop", name: "Portable", last: NOW - 3600, ok: true },
    { id: "board", name: "Pi", last: null, ok: false },
  ]);
  assert.equal(stale, false);
  assert.deepEqual(site, { url: "https://example.org", ok: true });
});

test("servers: a machine that is off, unknown, or a report that is too old", () => {
  const off = { laptop: { ...status.laptop, online: false } };
  const laptop = report(off).machines[1];
  assert.equal(laptop.online, false);
  assert.equal(laptop.uptime, null);
  assert.deepEqual([laptop.services[0].running, laptop.others], [false, []]);
  const unknown = report({ ...off, network: false }).machines[1];
  assert.deepEqual([unknown.online, unknown.services[0].running], [null, null]);
  assert.equal(report({ checked: NOW - 700 }).stale, true);
  for (const junk of [null, "x", {}, { status: [] }]) assert.deepEqual(buildReport(junk, servers, NOW).machines, []);
});

const alert = (key: string, start: number, end: number | null = null) => ({ key, title: key, start, end });

test("servers: the banner only shows real failures of a report that can be trusted", () => {
  const alerts = [alert("laptop-unplugged", 1), alert("laptop-offline", 2), alert("site", 3, 4), { key: 1 }];
  const down = report({}, alerts);
  assert.deepEqual(
    down.alerts.map((a) => a.key),
    ["site", "laptop-offline", "laptop-unplugged"],
  );
  assert.deepEqual(
    failures(down).map((a) => a.key),
    ["laptop-offline"],
  );
  assert.deepEqual(summary(down), { title: "laptop-offline", detail: "Et aussi : laptop-unplugged" });
  assert.deepEqual(failures(unreachable("Jarvis ne répond pas.", down)), []);
  assert.equal(summary(unreachable("Jarvis ne répond pas.", down)).title, "État inconnu");
  assert.deepEqual(failures(report({ checked: 1 }, alerts)), []);
  assert.deepEqual(summary(report()), { title: "Tout est en ordre", detail: "Le Pi, le Portable et example.org répondent" });
  for (const [key, serious] of Object.entries({ "pi-container-x": true, "mac-battery": true, "mac-disk": false, "backup-pi": false }))
    assert.equal(report({}, [alert(key, 1)]).alerts[0].critical, serious, key);
});

test("servers: moments and durations in French", () => {
  const at = (iso: string) => new Date(iso).getTime() / 1000;
  const now = new Date("2026-12-26T10:00:00");
  assert.equal(moment(at("2026-12-26T03:40:00"), now), "aujourd'hui, 3 h 40");
  assert.equal(moment(at("2026-12-25T22:00:00"), now), "hier, 22 h");
  assert.match(moment(at("2026-12-23T03:40:00"), now), /^23 déc\.?.*, 3 h 40$/);
  assert.deepEqual([20, 720, 82_800, 800_000].map(duration), ["1 min", "12 min", "23 h", "9 jours"]);
  assert.equal(period(at("2026-12-26T09:32:00"), null, now), "depuis 9 h 32");
  assert.equal(period(at("2026-12-25T22:00:00"), null, now), "depuis hier, 22 h");
  assert.equal(period(at("2026-12-25T08:54:00"), at("2026-12-25T09:10:00"), now), "hier, de 8 h 54 à 9 h 10");
  assert.equal(period(at("2026-12-25T22:00:00"), at("2026-12-26T06:00:00"), now), "hier, 22 h → aujourd'hui, 6 h");
});

test("servers: configuration mistakes are explained", () => {
  const problems = (raw: object) => {
    try {
      buildConfig({ vault: { path: tmpdir() }, ...raw });
      return "";
    } catch (e) {
      return (e as ConfigError).message;
    }
  };
  assert.match(problems({ jarvis: { enabled: true } }), /jarvis\.url[\s\S]*jarvis\.tokenFile/);
  assert.match(problems({ servers: { services: [{ machine: "a", container: "(", name: "x" }] } }), /services\[0\]\.container/);
  assert.match(problems({ servers: { siteUrl: "ftp://x" } }), /servers\.siteUrl/);
  assert.equal(problems({ jarvis: { url: "" } }), "");
});

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
}

test("servers: routes, token kept on the server, only the configured actions", async () => {
  const folder = mkdtempSync(join(tmpdir(), "cockpit-jarvis-"));
  writeFileSync(join(folder, "token"), "secret-token\n");
  const actions: string[] = [];
  let tokenSeen: unknown;
  const jarvis = createServer(async (req, res) => {
    tokenSeen = req.headers["x-jarvis-token"];
    let body = "";
    for await (const chunk of req) body += chunk;
    if (req.url === "/api/servers") return res.end(JSON.stringify({ status, alerts: [] }));
    actions.push(body);
    res.end(
      JSON.stringify(body.includes("docs") ? { ok: false, message: "Échec : injoignable" } : { ok: true, message: "Service redémarré." }),
    );
  });
  const jarvisPort = await listen(jarvis);
  const vault = createTestVault({
    jarvis: { enabled: true, url: `http://127.0.0.1:${jarvisPort}/`, tokenFile: join(folder, "token") },
    servers: settings,
  });
  const registry = new ModuleRegistry([serversModule]);
  const cockpit = createServer(async (req, res) => {
    try {
      if (!(await registry.handle(new URL(req.url ?? "/", "http://localhost"), req, res))) sendText(res, 404);
    } catch (e) {
      sendText(res, e instanceof HttpError ? e.status : 500, (e as Error).message);
    }
  });
  const base = `http://127.0.0.1:${await listen(cockpit)}/api/servers`;
  const restart = (target: unknown) =>
    fetch(`${base}/restart`, { method: "POST", headers: { origin: "http://localhost:4321" }, body: JSON.stringify({ target }) });

  const text = await (await fetch(base)).text();
  assert.equal(tokenSeen, "secret-token");
  assert.ok(!text.includes("secret-token"));
  assert.equal((JSON.parse(text) as ServersData).machines.length, 2);

  assert.deepEqual(await (await restart("dns")).json(), { message: "Service redémarré." });
  const failed = await restart("docs");
  assert.deepEqual([failed.status, await failed.text()], [502, "Échec : injoignable"]);
  for (const target of ["game", "jarvis", "", null, "dns; reboot"]) assert.equal((await restart(target)).status, 400);
  const elsewhere = await fetch(`${base}/restart`, {
    method: "POST",
    headers: { origin: "https://evil.example" },
    body: '{"target":"dns"}',
  });
  assert.equal(elsewhere.status, 403);
  assert.deepEqual(actions, ['{"action":"restart","target":"dns"}', '{"action":"restart","target":"docs"}']);

  // Jarvis stops: the last known state stays, marked as such
  await new Promise((resolve) => (jarvis.close(resolve), jarvis.closeAllConnections()));
  const last = (await (await fetch(base)).json()) as ServersData;
  assert.deepEqual([last.reachable, last.error, last.machines.length], [false, "Jarvis ne répond pas.", 2]);
  cockpit.close();
  cockpit.closeAllConnections();
  vault.cleanup();
  rmSync(folder, { recursive: true });
});
