import assert from "node:assert/strict";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { HttpError, sendText } from "../server/core/http.ts";
import { ModuleRegistry } from "../server/core/registry.ts";
import { agendaModule } from "../server/modules/agenda/index.ts";
import { createTestVault } from "./helpers.ts";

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

function call(port: number, method: string, path: string, body?: unknown) {
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, method, path, headers: { "content-type": "application/json" } }, (res) => {
      let text = "";
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, text }));
    });
    req.on("error", reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

test("the agenda module adds, shows, updates and removes an appointment through its routes", async () => {
  const vault = createTestVault();
  const { port, server } = await serve(new ModuleRegistry([agendaModule]));
  const appointment = {
    date: "2026-12-28",
    start: "14:00",
    end: "15:00",
    type: "appointment",
    title: "Dentiste",
    place: "",
    module: "",
    note: "",
  };
  assert.equal((await call(port, "POST", "/api/agenda", appointment)).status, 201);
  assert.equal((await call(port, "POST", "/api/agenda", appointment)).status, 409); // same row twice

  const calendar = JSON.parse((await call(port, "GET", "/api/agenda/calendar?from=2026-12-28&to=2026-12-28")).text);
  const event = calendar.days[0].events.find((e: { title: string }) => e.title === "Dentiste");
  assert.ok(event, "the appointment is in the calendar");

  assert.equal((await call(port, "POST", "/api/agenda/update", { ...appointment, id: event.id, place: "Fribourg" })).status, 200);
  const updated = JSON.parse((await call(port, "GET", "/api/agenda/calendar?from=2026-12-28&to=2026-12-28")).text);
  const moved = updated.days[0].events.find((e: { title: string }) => e.title === "Dentiste");
  assert.equal(moved.place, "Fribourg");

  assert.equal((await call(port, "POST", "/api/agenda/remove", { id: moved.id })).status, 204);
  assert.equal((await call(port, "POST", "/api/agenda/remove", { id: moved.id })).status, 404);
  assert.equal((await call(port, "GET", "/api/agenda/calendar?from=28.12.2026&to=2026-12-28")).status, 400);
  server.close();
  vault.cleanup();
});

test("switched off, the agenda module answers nothing", async () => {
  const vault = createTestVault();
  const { port, server } = await serve(new ModuleRegistry([agendaModule], { agenda: { enabled: false } }));
  assert.equal((await call(port, "GET", "/api/agenda/calendar?from=2026-12-28&to=2026-12-28")).status, 404);
  assert.equal((await call(port, "POST", "/api/agenda", {})).status, 404);
  server.close();
  vault.cleanup();
});
