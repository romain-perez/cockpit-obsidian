// Devices allowed to use the Cockpit, when it is reachable from the network (config: server.deviceAccess).
//
// A new device asks for access and gets a code. The code is typed or confirmed on a device already allowed, or in
// a terminal of the server (server/devices-cli.ts). The device then keeps a secret in a cookie that its scripts can't
// read; only the hash of this secret is stored here. The phone widgets can't keep a cookie: they send a key that opens
// their own data only, to read. Removing a device makes its secret useless at once.
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { config } from "../config.ts";
import { HttpError } from "./http.ts";
import { readJson, updateJson } from "./safe-write.ts";
import type { DeviceInfo, DeviceRequest, DeviceState } from "../../shared/types.ts";

const COOKIE = "cockpit_device";
const REQUEST_MS = 10 * 60_000;
const MAX_REQUESTS = 5;
const MAX_NAME = 40;
const COOKIE_DAYS = 400; // the longest a browser accepts; renewed at each visit
const DAY_MS = 86_400_000;

interface Stored {
  id: string;
  name: string;
  hash: string;
  /** Key of the phone widgets: GET /api/widgets/… and POST /api/widgets/open, nothing else. */
  scope?: "widgets";
}
interface StoredDevice extends Stored {
  added: number;
  seen: number;
}
interface StoredRequest extends Stored {
  code: string;
  expires: number;
}
interface DevicesFile {
  devices: StoredDevice[];
  requests: StoredRequest[];
}

const filePath = () => join(config().server.stateFolder, "devices.json");
const live = (file: DevicesFile | null, now: number): DevicesFile => ({
  devices: file?.devices ?? [],
  requests: (file?.requests ?? []).filter((r) => r.expires > now),
});
const read = (now = Date.now()) => live(readJson<DevicesFile>(filePath()), now);
const update = (change: (file: DevicesFile) => DevicesFile, now = Date.now()) =>
  updateJson<DevicesFile>(filePath(), (current) => change(live(current, now)));

const hashOf = (secret: string): string => createHash("sha256").update(secret).digest("hex");
const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

interface Credentials {
  id: string;
  hash: string;
  scope?: "widgets";
}

/** "cockpit_device=<id>.<secret>" among the cookies, or "Bearer <id>.<secret>" for the widgets. */
function credentials(req: IncomingMessage): Credentials | null {
  const key = /^Bearer ([0-9a-f]{12})\.([\w-]{43})$/.exec(req.headers.authorization ?? "");
  if (key) return { id: key[1], hash: hashOf(key[2]), scope: "widgets" };
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const match = /^\s*cockpit_device=([0-9a-f]{12})\.([\w-]{43})\s*$/.exec(part);
    if (match) return { id: match[1], hash: hashOf(match[2]) };
  }
  return null;
}
function find<T extends Stored>(list: readonly T[], req: IncomingMessage): T | null {
  const given = credentials(req);
  return (given && list.find((d) => d.id === given.id && d.scope === given.scope && same(d.hash, given.hash))) || null;
}

/** Once a day is enough, and spares the disk. */
async function markSeen(device: StoredDevice, now: number): Promise<void> {
  if (now - device.seen > DAY_MS)
    await update((f) => ({ ...f, devices: f.devices.map((d) => (d.id === device.id ? { ...d, seen: now } : d)) }), now);
}

/** Whether this request may read and write the data (for the widgets: read their own). */
export async function deviceAllowed(req: IncomingMessage, path: string, now = Date.now()): Promise<boolean> {
  if (!config().server.deviceAccess) return true;
  const device = find(read(now).devices, req);
  if (!device) return false;
  if (device.scope !== "widgets") return true;
  const opens = req.method === "POST" && path === "/api/widgets/open"; // only says which page the app goes to
  if (!opens && (req.method !== "GET" || !path.startsWith("/api/widgets/"))) return false;
  await markSeen(device, now);
  return true;
}

const setCookie = (res: ServerResponse, value: string) =>
  res.setHeader("set-cookie", `${COOKIE}=${value}; Path=/; Max-Age=${COOKIE_DAYS * 86_400}; HttpOnly; Secure; SameSite=Strict`);

/** What the interface shows first: the Cockpit, the code to confirm, or the request form. */
export async function deviceState(req: IncomingMessage, res: ServerResponse, now = Date.now()): Promise<DeviceState> {
  if (!config().server.deviceAccess) return { status: "allowed" };
  const file = read(now);
  const device = find(file.devices, req);
  if (device) {
    if (!device.scope) setCookie(res, /cockpit_device=([^;\s]+)/.exec(req.headers.cookie!)![1]);
    await markSeen(device, now);
    return { status: "allowed" };
  }
  const request = find(file.requests, req);
  return request ? { status: "waiting", code: request.code } : { status: "unknown" };
}

const cleanName = (name: unknown): string =>
  typeof name === "string"
    ? name
        .replace(/[\p{C}\s]+/gu, " ")
        .trim()
        .slice(0, MAX_NAME)
        .trim()
    : "";

export async function requestAccess(
  req: IncomingMessage,
  res: ServerResponse,
  { name: rawName, scope: rawScope }: { name?: unknown; scope?: unknown },
  now = Date.now(),
): Promise<DeviceState> {
  if (!config().server.deviceAccess) return { status: "allowed" };
  const name = cleanName(rawName);
  if (!name) throw new HttpError(400, "Donne un nom à cet appareil.");
  const scope = rawScope === "widgets" ? ({ scope: rawScope } as const) : {};
  const id = randomBytes(6).toString("hex");
  const secret = randomBytes(32).toString("base64url");
  let code = "";
  await update((file) => {
    const requests = file.requests.filter((r) => r !== find(file.requests, req)); // asking again replaces the request
    if (requests.length >= MAX_REQUESTS) throw new HttpError(429, "Trop de demandes en attente : réessaie dans quelques minutes.");
    do code = String(randomInt(1_000_000)).padStart(6, "0");
    while (requests.some((r) => r.code === code));
    return { ...file, requests: [...requests, { id, name, hash: hashOf(secret), ...scope, code, expires: now + REQUEST_MS }] };
  }, now);
  if (scope.scope) return { status: "waiting", code, key: `${id}.${secret}` };
  setCookie(res, `${id}.${secret}`);
  return { status: "waiting", code };
}

export async function approve(code: unknown, now = Date.now()): Promise<string> {
  let name = "";
  await update((file) => {
    const request = file.requests.find((r) => r.code === code);
    if (!request) throw new HttpError(404, "Code inconnu ou expiré : refais la demande sur l'appareil.");
    name = request.name;
    const { id, hash, scope } = request;
    const device = { id, name, hash, ...(scope && { scope }), added: now, seen: now };
    return { devices: [...file.devices, device], requests: file.requests.filter((r) => r !== request) };
  }, now);
  return name;
}

/** Forgets a device, or refuses a request. */
export async function removeDevice(id: unknown): Promise<string> {
  let name = "";
  await update((file) => {
    const found = [...file.devices, ...file.requests].find((d) => d.id === id);
    if (!found) throw new HttpError(404, "Appareil introuvable.");
    name = found.name;
    return { devices: file.devices.filter((d) => d.id !== id), requests: file.requests.filter((r) => r.id !== id) };
  });
  return name;
}

/** For the "Appareils" page: never the hashes. */
export function listDevices(req: IncomingMessage | null, now = Date.now()): { devices: DeviceInfo[]; requests: DeviceRequest[] } {
  const file = read(now);
  const mine = req && find(file.devices, req);
  return {
    devices: file.devices.map(({ id, name, added, seen, scope }) => ({
      id,
      name,
      added,
      seen,
      widgets: scope === "widgets",
      current: id === mine?.id,
    })),
    requests: file.requests.map(({ id, name, code, scope }) => ({ id, name, code, widgets: scope === "widgets" })),
  };
}
