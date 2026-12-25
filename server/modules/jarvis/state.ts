// From the state sent by Jarvis to what the interface shows. Pure: tested.
import type { AgendaEvent, JarvisExchange, JarvisSource, JarvisState } from "../../../shared/types.ts";

const SOURCES: readonly JarvisSource[] = ["local", "telegram", "voice", "cockpit"];
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const object = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const source = (value: unknown): JarvisSource => SOURCES.find((s) => s === value) ?? "local";

/** Jarvis announces what it added; only what is really in the agenda is shown (it may have failed, or been removed). */
function addedEvents(value: unknown, agenda: readonly AgendaEvent[]): JarvisExchange["added"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const { date, title } = object(item);
    const event = agenda.find((e) => e.date === date && e.title === title);
    return event ? [{ date: event.date, start: event.start, title: event.title }] : [];
  });
}

export function buildJarvisState(answer: unknown, agenda: readonly AgendaEvent[]): JarvisState {
  const raw = object(answer);
  const pending = object(raw.pending);
  const history = Array.isArray(raw.history) ? raw.history.map(object) : [];
  return {
    reachable: true,
    error: text(raw.error) || null,
    busy: raw.busy === true,
    activity: text(raw.activity),
    current: raw.busy === true ? { question: text(raw.question), source: source(raw.source) } : null,
    pending: text(pending.id) ? { id: text(pending.id), command: text(pending.command), description: text(pending.description) } : null,
    exchanges: history
      .map((e) => ({
        question: text(e.question),
        answer: text(e.answer),
        failed: e.isError === true,
        source: source(e.source),
        askedAt: text(e.askedAt) || text(e.at) || null,
        added: addedEvents(e.added, agenda),
      }))
      .reverse(),
  };
}

export const silentJarvis = (error: string, last: JarvisState | null): JarvisState => ({
  reachable: false,
  error,
  busy: false,
  activity: "",
  current: null,
  pending: null,
  exchanges: last?.exchanges ?? [],
});
