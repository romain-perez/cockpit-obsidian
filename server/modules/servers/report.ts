// From the report of the watcher (raw, sent by Jarvis) to what the interface shows. Pure: tested.
import type { Config } from "../../config.ts";
import type { ServerAlert, ServerGauge, ServerMachine, ServersData } from "../../../shared/types.ts";

/** The watcher runs every 2 minutes: beyond this, it has stopped. */
const STALE_AFTER_S = 10 * 60;
const FULL_DISK = 90;
const LOW_BATTERY = 20;
/** Hottest normal temperature: a laptop runs hotter than a small board. */
const HOT = { laptop: 90, board: 75 };

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const object = (value: unknown): Raw => (isObject(value) ? value : {});
const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const boolean = (value: unknown): boolean | null => (typeof value === "boolean" ? value : null);
const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value)));

/** Problems that stop something, as opposed to those that only deserve a look. */
export const isCritical = (key: string): boolean => /-offline$|-battery$|^site$|-container-/.test(key);

function gaugesOf(raw: Raw): ServerGauge[] {
  const gauges: ServerGauge[] = [];
  const battery = number(raw.battery),
    temperature = number(raw.temperature),
    used = number(raw.memory_used_mb),
    total = number(raw.memory_total_mb),
    disk = number(raw.disk_percent),
    free = number(raw.disk_free_gb);
  if (battery !== null)
    gauges.push({
      id: "battery",
      name: "Batterie",
      value: `${battery} %`,
      percent: clamp(battery),
      high: raw.plugged === false && battery <= LOW_BATTERY,
    });
  if (temperature !== null) {
    const limit = battery === null ? HOT.board : HOT.laptop;
    gauges.push({
      id: "temperature",
      name: "Température",
      value: `${temperature} °C`,
      percent: clamp((temperature / limit) * 100),
      high: temperature >= limit,
    });
  }
  if (used !== null && total) {
    const gb = (mb: number) => (mb / 1000).toFixed(1).replace(".", ",");
    gauges.push({
      id: "memory",
      name: "Mémoire",
      value: `${gb(used)} sur ${Math.round(total / 1000)} Go`,
      percent: clamp((used / total) * 100),
      high: used / total >= 0.9,
    });
  }
  if (disk !== null)
    gauges.push({
      id: "disk",
      name: "Disque",
      value: free === null ? `${disk} %` : `${free} Go libres`,
      percent: clamp(disk),
      high: disk >= FULL_DISK,
    });
  return gauges;
}

function machineOf(id: string, raw: Raw, networkOk: boolean, settings: Config["servers"]): ServerMachine {
  const containers = Array.isArray(raw.containers) ? raw.containers.filter((c): c is string => typeof c === "string") : null;
  const declared = boolean(raw.online);
  // The machine that writes the report has no "online" field: it is on, since it writes
  const online = declared === false && !networkOk ? null : (declared ?? true);
  const known = settings.services.filter((s) => s.machine === id);
  return {
    id,
    name: settings.machines[id]?.name ?? id,
    model: settings.machines[id]?.model ?? "",
    online,
    lastSeen: number(raw.last_seen),
    uptime: online ? number(raw.uptime) : null,
    plugged: boolean(raw.plugged),
    gauges: gaugesOf(raw),
    services: known.map((s) => ({
      name: s.name,
      description: s.description,
      running: online && containers ? containers.some((c) => s.container.test(c)) : online === false ? false : null,
      restart: s.restart,
      restartNote: s.restartNote,
      link: s.link,
    })),
    others: online && containers ? containers.filter((c) => !known.some((s) => s.container.test(c))) : [],
  };
}

function alertsOf(value: unknown): ServerAlert[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((item) => {
      const { key, title, start, end } = object(item);
      if (typeof key !== "string" || typeof title !== "string" || number(start) === null) return [];
      return [{ key, title, start: start as number, end: number(end), critical: isCritical(key) }];
    })
    .sort((a, b) => b.start - a.start);
}

/** `answer` is the body of GET /api/servers of Jarvis; `nowS` the current epoch in seconds. */
export function buildReport(answer: unknown, settings: Config["servers"], nowS: number): ServersData {
  const { status: rawStatus, alerts } = object(answer);
  const status = object(rawStatus);
  const checkedAt = number(status.checked);
  // Every object with a disk or a list of containers is a machine; the configured ones come first, in their order
  const found = Object.keys(status).filter((id) => isObject(status[id]));
  const ids = [...Object.keys(settings.machines).filter((id) => found.includes(id)), ...found.filter((id) => !(id in settings.machines))];
  const backups = ids.flatMap((id) => Object.entries(object(object(status[id]).backups)));
  return {
    reachable: true,
    error: null,
    checkedAt,
    stale: checkedAt === null || nowS - checkedAt > STALE_AFTER_S,
    site: boolean(status.site) === null ? null : { url: settings.siteUrl, ok: status.site === true },
    machines: ids.map((id) => machineOf(id, object(status[id]), status.network !== false, settings)),
    backups: backups.map(([id, raw]) => ({
      id,
      name: settings.machines[id]?.name ?? id,
      last: number(object(raw).last),
      ok: object(raw).ok === true,
    })),
    alerts: alertsOf(alerts),
  };
}

/** Jarvis does not answer: the last known report, marked as such. */
export const unreachable = (error: string, last: ServersData | null): ServersData => ({
  ...(last ?? { checkedAt: null, stale: true, site: null, machines: [], backups: [], alerts: [] }),
  reachable: false,
  error,
});
