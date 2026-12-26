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
  assert.equal(deviceAllowed(b.req()), true);
  assert.deepEqual(await deviceState(b.req(), b.res), { status: "allowed" });
  vault.cleanup();
});

test("devices: ask, confirm, use, remove", async () => {
  const vault = vaultWith(true);
  const phone = browser();
  assert.equal(deviceAllowed(phone.req()), false);
  assert.deepEqual(await deviceState(phone.req(), phone.res, T0), { status: "unknown" });
  await assert.rejects(requestAccess(phone.req(), phone.res, "  \n ", T0), /nom/);

  const asked = await requestAccess(phone.req(), phone.res, " Mon\n téléphone ", T0);
  assert.ok(asked.status === "waiting" && /^\d{6}$/.test(asked.code));
  assert.match(phone.cookie(), /HttpOnly; Secure; SameSite=Strict$/);
  assert.deepEqual(await deviceState(phone.req(), phone.res, T0), asked);
  assert.equal(deviceAllowed(phone.req()), false); // waiting is not allowed
  const wrong = asked.code === "000000" ? "000001" : "000000";
  await assert.rejects(approve(wrong, T0), /Code inconnu/);
  await assert.rejects(approve(undefined, T0), /Code inconnu/);

  assert.equal(await approve(asked.code, T0), "Mon téléphone");
  assert.equal(deviceAllowed(phone.req()), true);
  assert.deepEqual(await deviceState(phone.req(), phone.res, T0), { status: "allowed" });
  await assert.rejects(approve(asked.code, T0), /Code inconnu/); // used once
  // Someone else, or a made-up secret for the right device
  const [device] = listDevices(phone.req(), T0).devices;
  assert.equal(device.current, true);
  const forged = { headers: { cookie: `cockpit_device=${device.id}.${"A".repeat(43)}` } } as IncomingMessage;
  assert.equal(deviceAllowed(forged), false);
  assert.equal(deviceAllowed({ headers: { cookie: "cockpit_device=x" } } as IncomingMessage), false);

  const file = join(vault.config.server.stateFolder, "devices.json");
  const secret = /\.([\w-]{43});/.exec(phone.cookie())![1];
  assert.equal(readFileSync(file, "utf8").includes(secret), false); // only its hash
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(JSON.stringify(listDevices(null, T0)).includes("hash"), false);

  assert.equal(await removeDevice(device.id), "Mon téléphone");
  assert.equal(deviceAllowed(phone.req()), false);
  await assert.rejects(removeDevice(device.id), /introuvable/);
  vault.cleanup();
});

test("devices: requests expire, are limited, and are replaced when asked again", async () => {
  const vault = vaultWith(true);
  const phone = browser();
  const first = await requestAccess(phone.req(), phone.res, "A", T0);
  assert.ok(first.status === "waiting");
  await assert.rejects(approve(first.code, T0 + 11 * MINUTE), /expiré/);
  assert.deepEqual(await deviceState(phone.req(), phone.res, T0 + 11 * MINUTE), { status: "unknown" });

  await requestAccess(phone.req(), phone.res, "A", T0);
  await requestAccess(phone.req(), phone.res, "B", T0);
  assert.deepEqual(
    listDevices(null, T0).requests.map((r) => r.name),
    ["B"],
  );
  for (let i = 0; i < 4; i++) await requestAccess(browser().req(), browser().res, `X${i}`, T0);
  await assert.rejects(requestAccess(browser().req(), browser().res, "de trop", T0), /Trop de demandes/);
  assert.equal(listDevices(null, T0).requests.length, 5);
  vault.cleanup();
});
