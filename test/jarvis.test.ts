// Conversation with Jarvis: what is shown, what is sent, and the little Markdown of his answers.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { hostAllowed, HttpError, sendText } from "../server/core/http.ts";
import { ModuleRegistry } from "../server/core/registry.ts";
import { jarvisModule } from "../server/modules/jarvis/index.ts";
import { buildJarvisState } from "../server/modules/jarvis/state.ts";
import type { AgendaEvent, JarvisState } from "../shared/types.ts";
import { parseInline, parseMarkdown, plainText } from "../shared/jarvis-markdown.ts";
import { spokenSentences } from "../src/v2/jarvis/speech.ts";
import { createTestVault } from "./helpers.ts";

const event = { date: "2026-12-29", start: "14:00", title: "Dentiste" } as AgendaEvent;

test("jarvis: oldest exchange first, and only the events really in the agenda", () => {
  const state = buildJarvisState(
    {
      busy: false,
      question: "vieille question",
      error: "",
      pending: null,
      history: [
        {
          question: "b",
          answer: "B",
          source: "cockpit",
          askedAt: "2026-12-26T10:00:00Z",
          added: [event, { ...event, title: "Jamais écrit" }, 3],
        },
        { question: "a", answer: "A", source: "pigeon", isError: true, at: "2026-12-26T09:00:00Z" },
      ],
    },
    [event],
  );
  assert.deepEqual(
    state.exchanges.map((e) => [e.question, e.source, e.failed, e.askedAt, e.added.length]),
    [
      ["a", "local", true, "2026-12-26T09:00:00Z", 0],
      ["b", "cockpit", false, "2026-12-26T10:00:00Z", 1],
    ],
  );
  assert.deepEqual([state.current, state.pending, state.error], [null, null, null]);
  for (const junk of [null, [], "x", { history: "x", pending: 3 }]) assert.deepEqual(buildJarvisState(junk, []).exchanges, []);
});

test("jarvis: Markdown of the answers, as data", () => {
  const text = "Oui, **Monsieur**.\nTout va bien.\n\n## Serveurs\n- Pi : `41 °C`\n- Mac\n1. un\n\n```\nls\n- x\n```";
  assert.deepEqual(
    parseMarkdown(text).map((b) => [b.kind, b.kind === "list" ? b.items.length : b.kind === "code" ? b.text : b.lines.length]),
    [
      ["paragraph", 2],
      ["heading", 1],
      ["list", 2],
      ["list", 1],
      ["code", "ls\n- x"],
    ],
  );
  assert.deepEqual(parseInline("Voir [[Notes/Pi#Réseau|le Pi]] et [le site](https://example.org/a), ou https://example.org."), [
    { kind: "text", text: "Voir " },
    { kind: "note", note: "Notes/Pi", text: "le Pi" },
    { kind: "text", text: " et " },
    { kind: "link", text: "le site", href: "https://example.org/a" },
    { kind: "text", text: ", ou " },
    { kind: "link", text: "example.org", href: "https://example.org" },
    { kind: "text", text: "." },
  ]);
  assert.deepEqual(parseInline("[clic](javascript:alert(1)) <b>x</b>"), [{ kind: "text", text: "[clic](javascript:alert(1)) <b>x</b>" }]);
  assert.equal(plainText("**Oui**\n\n- a\n- b"), "Oui a, b");
  assert.deepEqual(parseMarkdown("```\nouvert"), [{ kind: "code", text: "ouvert" }]);
});

test("jarvis: what is read aloud", () => {
  assert.deepEqual(
    spokenSentences("Oui, **Monsieur**. Le Pi est à 41.5 °C ! 🎉\n\n- [[Notes/Agenda|l'agenda]]\n- `pihole`\n\n```\nls\n```"),
    ["Oui, Monsieur.", "Le Pi est à 41.5 °C !", "l'agenda", "pihole", "Le détail est à l'écran."],
  );
  assert.deepEqual(spokenSentences("Voir https://example.org/a et [le site](https://example.org)."), [
    "Voir le lien à l'écran et le site.",
  ]);
  assert.deepEqual(spokenSentences("🎉\n\n---"), []);
  const long = spokenSentences("mot ".repeat(200));
  assert.ok(long.length > 3 && long.every((x) => x.length <= 220));
});

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
}

test("jarvis: routes, and a silent Jarvis keeps the last exchanges", async () => {
  const folder = mkdtempSync(join(tmpdir(), "cockpit-jarvis-"));
  writeFileSync(join(folder, "token"), "secret-token");
  const received: string[] = [];
  const jarvis = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    if (req.method === "POST") received.push(`${req.url} ${body}`);
    if (req.url === "/api/voice/stt") return res.end('{"text":" compris "}');
    if (req.url === "/api/voice/tts") return res.end("RIFF");
    if (body.includes("occupé")) return res.writeHead(409).end('{"error":"Jarvis répond déjà à une question."}');
    res.end(JSON.stringify({ busy: false, history: [{ question: "q", answer: "r", source: "telegram" }] }));
  });
  const vault = createTestVault({
    jarvis: { enabled: true, url: `http://127.0.0.1:${await listen(jarvis)}`, tokenFile: join(folder, "token") },
  });
  const registry = new ModuleRegistry([jarvisModule]);
  const cockpit = createServer(async (req, res) => {
    try {
      if (!(await registry.handle(new URL(req.url ?? "/", "http://localhost"), req, res))) sendText(res, 404);
    } catch (e) {
      sendText(res, e instanceof HttpError ? e.status : 500, (e as Error).message);
    }
  });
  const base = `http://127.0.0.1:${await listen(cockpit)}/api/jarvis`;
  const send = (route: string, body: unknown, origin = "http://localhost:4321") =>
    fetch(`${base}/${route}`, { method: "POST", headers: { origin }, body: JSON.stringify(body) });

  assert.ok(!(await (await fetch(base)).text()).includes("secret-token"));
  assert.equal((await send("ask", { question: "salut" })).status, 200);
  assert.equal((await send("approve", { id: "x", approved: false })).status, 200);
  assert.equal((await send("reset", {})).status, 200);
  const busy = await send("ask", { question: "occupé ?" });
  assert.deepEqual([busy.status, await busy.text()], [409, "Jarvis répond déjà à une question."]);
  assert.equal((await send("ask", { question: "à voix haute", spoken: true })).status, 200);
  assert.equal(received.at(-1), '/api/ask {"question":"à voix haute","source":"voice"}');
  const speech = (route: string, body: string | Uint8Array<ArrayBuffer>, type: string) =>
    fetch(`${base}/${route}`, { method: "POST", headers: { origin: "http://localhost:4321", "content-type": type }, body });
  assert.deepEqual(await (await speech("listen", "son", "audio/webm;codecs=opus")).json(), { text: "compris" });
  assert.equal(received.at(-1), "/api/voice/stt son");
  const wav = await speech("speak", JSON.stringify({ text: "Bonjour" }), "application/json");
  assert.deepEqual([wav.headers.get("content-type"), await wav.text()], ["audio/wav", "RIFF"]);
  const sent = received.length;
  assert.equal((await speech("listen", "x", "text/html")).status, 415);
  assert.equal((await speech("listen", "", "audio/ogg")).status, 400);
  assert.equal((await speech("listen", new Uint8Array(4 * 1024 * 1024 + 1), "audio/ogg")).status, 413);
  assert.equal((await speech("speak", JSON.stringify({ text: "x".repeat(601) }), "application/json")).status, 400);
  for (const [route, body] of [
    ["ask", { question: " " }],
    ["ask", { question: "x".repeat(4001) }],
    ["ask", {}],
    ["approve", { id: "x", approved: "true" }],
    ["approve", { approved: true }],
  ] as const)
    assert.equal((await send(route, body)).status, 400);
  // Another website can neither ask nor approve
  assert.equal((await send("approve", { id: "x", approved: true }, "https://evil.example")).status, 403);
  assert.equal(received.length, sent);
  assert.deepEqual(received.slice(0, 2), ['/api/ask {"question":"salut","source":"cockpit"}', '/api/approve {"id":"x","approved":false}']);

  await new Promise((resolve) => (jarvis.close(resolve), jarvis.closeAllConnections()));
  const last = (await (await fetch(base)).json()) as JarvisState;
  assert.deepEqual([last.reachable, last.exchanges.length], [false, 1]);
  assert.equal((await send("ask", { question: "salut" })).status, 503);
  cockpit.close();
  cockpit.closeAllConnections();
  vault.cleanup();
  rmSync(folder, { recursive: true });
});

test("the Cockpit only answers under the names it knows (DNS rebinding)", async () => {
  const vault = createTestVault({ server: { allowedOrigins: ["https://cockpit.example.ts.net"] } });
  const server = createServer((req, res) => sendText(res, hostAllowed(req) ? 200 : 403));
  const port = await listen(server);
  const as = (host: string) =>
    new Promise((resolve) =>
      request({ host: "127.0.0.1", port, headers: { host } }, (res) => (res.resume(), resolve(res.statusCode))).end(),
    );
  assert.deepEqual(await Promise.all(["localhost:4321", "127.0.0.1:4321", "cockpit.example.ts.net"].map(as)), [200, 200, 200]);
  assert.deepEqual(await Promise.all(["evil.example:4321", "localhost:9999"].map(as)), [403, 403]);
  server.close();
  vault.cleanup();
});
