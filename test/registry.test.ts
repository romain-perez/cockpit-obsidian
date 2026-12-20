import assert from "node:assert/strict";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { HttpError, sendJson, sendText } from "../server/core/http.ts";
import type { CockpitModule } from "../server/core/module.ts";
import { ModuleRegistry } from "../server/core/registry.ts";
import { createTestVault } from "./helpers.ts";

/** A small module for the tests: GET /api/<id>, POST /api/<id>/echo. */
function fakeModule(id: string, extra: Partial<CockpitModule> = {}): CockpitModule {
  return {
    manifest: { id, name: `Module ${id}`, version: "1.0.0", icon: "folder", description: "Pour les tests." },
    registerRoutes(router) {
      router.get("", ({ res }) => sendJson(res, { id }));
      router.post("/echo", async ({ res, body }) => sendJson(res, await body()));
    },
    ...extra,
  };
}

/** Serves the registry like main.ts does (404 when no module owns the path). */
async function serve(registry: ModuleRegistry): Promise<{ port: number; server: Server }> {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    try {
      if (await registry.handle(url, req, res)) return;
      sendText(res, 404, "Route inconnue");
    } catch (e) {
      if (e instanceof HttpError) return sendText(res, e.status, e.message);
      sendText(res, 500, String(e));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { port: (server.address() as AddressInfo).port, server };
}

function call(port: number, method: string, path: string, body?: unknown, origin?: string) {
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (origin) headers.origin = origin;
    const req = request({ host: "127.0.0.1", port, method, path, headers }, (res) => {
      let text = "";
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, text }));
    });
    req.on("error", reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

test("routes /api/<id>/… to the module, and only what it declared", async () => {
  const vault = createTestVault();
  const { port, server } = await serve(new ModuleRegistry([fakeModule("notes"), fakeModule("money")]));
  assert.deepEqual(JSON.parse((await call(port, "GET", "/api/notes")).text), { id: "notes" });
  assert.deepEqual(JSON.parse((await call(port, "GET", "/api/money")).text), { id: "money" });
  assert.deepEqual(JSON.parse((await call(port, "POST", "/api/notes/echo", { a: 1 })).text), { a: 1 });
  assert.equal((await call(port, "GET", "/api/notes/echo")).status, 404); // POST only
  assert.equal((await call(port, "POST", "/api/notes")).status, 404); // GET only
  assert.equal((await call(port, "GET", "/api/other")).status, 404);
  server.close();
  vault.cleanup();
});

test("POST routes are protected by the core: foreign origin refused, invalid JSON refused", async () => {
  const vault = createTestVault();
  const { port, server } = await serve(new ModuleRegistry([fakeModule("notes")]));
  assert.equal((await call(port, "POST", "/api/notes/echo", {}, "https://evil.example")).status, 403);
  assert.equal((await call(port, "POST", "/api/notes/echo", {}, "http://localhost:4321")).status, 200);
  const broken = await new Promise<number>((resolve) => {
    const req = request({ host: "127.0.0.1", port, method: "POST", path: "/api/notes/echo" }, (res) => resolve(res.statusCode ?? 0));
    req.end("{pas du json");
  });
  assert.equal(broken, 400);
  server.close();
  vault.cleanup();
});

test("a module switched off has no routes and is not listed", async () => {
  const vault = createTestVault();
  const registry = new ModuleRegistry([fakeModule("notes"), fakeModule("money")], { money: { enabled: false } });
  assert.deepEqual(
    registry.list().map((m) => m.id),
    ["notes"],
  );
  assert.ok(registry.has("notes") && !registry.has("money"));
  const { port, server } = await serve(registry);
  assert.equal((await call(port, "GET", "/api/money")).status, 404);
  server.close();
  vault.cleanup();
});

test("refuses invalid, reserved or duplicate modules and routes", () => {
  assert.throws(() => new ModuleRegistry([fakeModule("Notes")]), /identifiant invalide/);
  assert.throws(() => new ModuleRegistry([fakeModule("modules")]), /réservé/);
  assert.throws(() => new ModuleRegistry([fakeModule("notes"), fakeModule("notes")]), /deux fois/);
  const badPath = fakeModule("notes", { registerRoutes: (router) => router.get("../config", () => {}) });
  assert.throws(() => new ModuleRegistry([badPath]), /chemin de route invalide/);
  const twice = fakeModule("notes", {
    registerRoutes(router) {
      router.get("/a", () => {});
      router.get("/a", () => {});
    },
  });
  assert.throws(() => new ModuleRegistry([twice]), /route déclarée deux fois/);
});
