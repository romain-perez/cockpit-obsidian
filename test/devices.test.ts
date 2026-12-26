// Devices allowed one by one: codes, cookie, removal.
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { approve, deviceAllowed, deviceState, listDevices, removeDevice, requestAccess } from "../server/core/devices.ts";
import { createTestVault } from "./helpers.ts";

const T0 = 1_900_000_000_000;
const MINUTE = 60_000;

/** A browser: keeps the last cookie received. */
function browser() {
  let cookie = "";
  const res = { setHeader: (_name: string, value: string) => (cookie = value) } as unknown as ServerResponse;
  const req = () => ({ headers: cookie ? { cookie: `other=1; ${cookie.split(";")[0]}` } : {} }) as IncomingMessage;
  return { req, res, cookie: () => cookie };
}
const vaultWith = (deviceAccess: boolean) => {
  const vault = createTestVault({ server: { deviceAccess, stateFolder: "/tmp" } });
  vault.config.server.stateFolder = join(vault.root, "state");
  return vault;
};

test("devices: nothing to ask when the option is off", async () => {
  const vault = vaultWith(false);
  const b = browser();
  assert.equal(await deviceAllowed(b.req(), "/api/today", T0), true);
  assert.deepEqual(await deviceState(b.req(), b.res), { status: "allowed" });
  vault.cleanup();
});

test("devices: ask, confirm, use, remove", async () => {
  const vault = vaultWith(true);
  const phone = browser();
  assert.equal(await deviceAllowed(phone.req(), "/api/today", T0), false);
  assert.deepEqual(await deviceState(phone.req(), phone.res, T0), { status: "unknown" });
  await assert.rejects(requestAccess(phone.req(), phone.res, { name: "  \n " }, T0), /nom/);

  const asked = await requestAccess(phone.req(), phone.res, { name: " Mon\n téléphone " }, T0);
  assert.ok(asked.status === "waiting" && /^\d{6}$/.test(asked.code));
  assert.match(phone.cookie(), /HttpOnly; Secure; SameSite=Strict$/);
  assert.deepEqual(await deviceState(phone.req(), phone.res, T0), asked);
  assert.equal(await deviceAllowed(phone.req(), "/api/today", T0), false); // waiting is not allowed
  const wrong = asked.code === "000000" ? "000001" : "000000";
  await assert.rejects(approve(wrong, T0), /Code inconnu/);
  await assert.rejects(approve(undefined, T0), /Code inconnu/);

  assert.equal(await approve(asked.code, T0), "Mon téléphone");
  assert.equal(await deviceAllowed(phone.req(), "/api/today", T0), true);
  assert.deepEqual(await deviceState(phone.req(), phone.res, T0), { status: "allowed" });
  await assert.rejects(approve(asked.code, T0), /Code inconnu/); // used once
  // Someone else, or a made-up secret for the right device
  const [device] = listDevices(phone.req(), T0).devices;
  assert.equal(device.current, true);
  const forged = { headers: { cookie: `cockpit_device=${device.id}.${"A".repeat(43)}` } } as IncomingMessage;
  assert.equal(await deviceAllowed(forged, "/api/today", T0), false);
  assert.equal(await deviceAllowed({ headers: { cookie: "cockpit_device=x" } } as IncomingMessage, "/api/today", T0), false);

  const file = join(vault.config.server.stateFolder, "devices.json");
  const secret = /\.([\w-]{43});/.exec(phone.cookie())![1];
  assert.equal(readFileSync(file, "utf8").includes(secret), false); // only its hash
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(JSON.stringify(listDevices(null, T0)).includes("hash"), false);

  assert.equal(await removeDevice(device.id), "Mon téléphone");
  assert.equal(await deviceAllowed(phone.req(), "/api/today", T0), false);
  await assert.rejects(removeDevice(device.id), /introuvable/);
  vault.cleanup();
});

test("devices: requests expire, are limited, and are replaced when asked again", async () => {
  const vault = vaultWith(true);
  const phone = browser();
  const first = await requestAccess(phone.req(), phone.res, { name: "A" }, T0);
  assert.ok(first.status === "waiting");
  await assert.rejects(approve(first.code, T0 + 11 * MINUTE), /expiré/);
  assert.deepEqual(await deviceState(phone.req(), phone.res, T0 + 11 * MINUTE), { status: "unknown" });

  await requestAccess(phone.req(), phone.res, { name: "A" }, T0);
  await requestAccess(phone.req(), phone.res, { name: "B" }, T0);
  assert.deepEqual(
    listDevices(null, T0).requests.map((r) => r.name),
    ["B"],
  );
  for (let i = 0; i < 4; i++) await requestAccess(browser().req(), browser().res, { name: `X${i}` }, T0);
  await assert.rejects(requestAccess(browser().req(), browser().res, { name: "de trop" }, T0), /Trop de demandes/);
  assert.equal(listDevices(null, T0).requests.length, 5);
  vault.cleanup();
});

test("devices: the key of the widgets reads their data and nothing else", async () => {
  const vault = vaultWith(true);
  const b = browser();
  const asked = await requestAccess(b.req(), b.res, { name: "Widgets iPhone", scope: "widgets" }, T0);
  assert.ok(asked.status === "waiting" && asked.key);
  assert.equal(b.cookie(), ""); // never a cookie: it would open the whole Cockpit
  const request = (method: string, headers = {}) =>
    ({ method, headers: { authorization: `Bearer ${asked.key}`, ...headers } }) as unknown as IncomingMessage;
  assert.equal(await deviceAllowed(request("GET"), "/api/widgets/agenda", T0), false); // not confirmed yet
  assert.equal(listDevices(null, T0).requests[0].widgets, true);
  await approve(asked.code, T0);

  assert.deepEqual(await deviceState(request("GET"), b.res, T0), { status: "allowed" });
  assert.equal(b.cookie(), "");
  assert.equal(await deviceAllowed(request("GET"), "/api/widgets/agenda", T0), true);
  assert.equal(await deviceAllowed(request("POST"), "/api/widgets/agenda", T0), false);
  assert.equal(await deviceAllowed(request("POST"), "/api/widgets/open", T0), true);
  assert.equal(await deviceAllowed(request("POST"), "/api/widgets/opened", T0), false);
  for (const path of ["/api/today", "/api/finances", "/api/devices", "/api/widget", "/api/widgets"])
    assert.equal(await deviceAllowed(request("GET"), path, T0), false, path);
  // The same key as a cookie does not open the Cockpit either
  const asCookie = { method: "GET", headers: { cookie: `cockpit_device=${asked.key}` } } as unknown as IncomingMessage;
  assert.equal(await deviceAllowed(asCookie, "/api/widgets/agenda", T0), false);
  assert.equal(await deviceAllowed(asCookie, "/api/today", T0), false);

  const [device] = listDevices(null, T0).devices;
  await deviceAllowed(request("GET"), "/api/widgets/agenda", T0 + 25 * 60 * MINUTE);
  assert.ok(listDevices(null).devices[0].seen > device.seen);
  await removeDevice(device.id);
  assert.equal(await deviceAllowed(request("GET"), "/api/widgets/agenda", T0), false);
  vault.cleanup();
});
