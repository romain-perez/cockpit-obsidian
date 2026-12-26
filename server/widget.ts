// Data of the desktop bar widget (extras/caelestia): next events, first tasks and state of the servers,
// with the same rules as the home page. Read every minute by the bar: keep it light.
import { failures, openAlerts, summary } from "../shared/servers-summary.ts";
import type { ServersData, Task, WidgetData } from "../shared/types.ts";
import type { Upcoming } from "../shared/upcoming.ts";
import { upcomingEvents } from "../shared/upcoming.ts";
import { config } from "./config.ts";
import { addDays, daysBetween, relativeDayLabel, today } from "./core/dates.ts";
import { buildCalendar } from "./modules/agenda/calendar.ts";
import { readServers } from "./modules/servers/index.ts";
import { buildToday } from "./today.ts";

const DAYS_AHEAD = 90; // like the main tile of the home page
const MAX_ROWS = 4;
const EXAM_WINDOW_DAYS = 7;

export interface WidgetInput {
  today: string; // "2026-11-18"
  time: string; // "14:55"
  events: Upcoming[]; // not finished yet, in order
  tasks: Pick<Task, "title" | "when" | "severity">[];
  servers: ServersData | null; // null: not followed
}

/** "ven. 20", with the month once the number alone could be another one: "ven. 20 févr." */
function dayLabel(from: string, date: string): string {
  const label = relativeDayLabel(from, date);
  if (daysBetween(from, date) < 28) return label;
  return `${label} ${new Date(`${date}T12:00:00`).toLocaleDateString("fr-CH", { month: "short" })}`;
}

/** Pure: used by tests. */
export function widgetFrom({ today, time, events, tasks, servers }: WidgetInput): WidgetData {
  const exam = events.find((e) => e.exam);
  const inDays = exam ? daysBetween(today, exam.date) : 0;
  return {
    events: events.slice(0, MAX_ROWS).map(({ title, place, date, start, end, exam }) => ({
      title,
      place,
      date,
      day: dayLabel(today, date),
      start,
      end,
      exam,
      now: date === today && start !== "" && start <= time,
    })),
    exam: exam && inDays <= EXAM_WINDOW_DAYS ? { title: exam.title, day: relativeDayLabel(today, exam.date), inDays } : null,
    tasks: {
      total: tasks.length,
      first: tasks.slice(0, MAX_ROWS).map(({ title, when, severity }) => ({ title, when, urgent: severity === "urgent" })),
    },
    servers: servers && {
      ...summary(servers),
      state:
        !servers.reachable || servers.stale
          ? "unknown"
          : failures(servers).length
            ? "failure"
            : openAlerts(servers).length
              ? "warning"
              : "ok",
    },
  };
}

export async function buildWidget(): Promise<WidgetData> {
  const { locale, jarvis } = config();
  const day = today();
  const time = new Date().toLocaleTimeString("fr-CH", { hour: "2-digit", minute: "2-digit", timeZone: locale.timeZone });
  const [{ tasks }, servers] = await Promise.all([buildToday(), jarvis.enabled ? readServers().catch(() => null) : null]);
  return widgetFrom({
    today: day,
    time,
    events: upcomingEvents(buildCalendar(day, addDays(day, DAYS_AHEAD)).days, day, time),
    tasks,
    servers,
  });
}
