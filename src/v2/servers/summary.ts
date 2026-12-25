// What the servers page says first, and what the red banner shows. Pure: tested.
import type { ServerAlert, ServersData } from "../../../shared/types.ts";

/** Problems going on now, the serious ones first. */
export const openAlerts = (data: ServersData): ServerAlert[] =>
  data.alerts.filter((a) => a.end === null).sort((a, b) => Number(b.critical) - Number(a.critical) || b.start - a.start);

/** Real failures only, and only when the report can be trusted. */
export const failures = (data: ServersData): ServerAlert[] =>
  data.reachable && !data.stale ? openAlerts(data).filter((a) => a.critical) : [];

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} et ${names.at(-1)}`);

export function summary(data: ServersData): { title: string; detail: string } {
  if (!data.reachable) return { title: "État inconnu", detail: data.error ?? "Jarvis ne répond pas." };
  if (data.stale) return { title: "Relevé trop vieux", detail: "La surveillance ne tourne plus : cet état est peut-être faux." };
  const open = openAlerts(data);
  if (open.length) return { title: open[0].title, detail: open.length > 1 ? `Et aussi : ${list(open.slice(1).map((a) => a.title))}` : "" };
  const answering = data.machines.filter((m) => m.online).map((m) => `le ${m.name}`);
  if (data.site?.ok && data.site.url) answering.push(new URL(data.site.url).hostname);
  const sentence = list(answering);
  return {
    title: "Tout est en ordre",
    detail: sentence && `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)} ${answering.length > 1 ? "répondent" : "répond"}`,
  };
}
