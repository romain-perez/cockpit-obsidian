// Data of the phone widgets (public/cockpit-widget.js, run by the app Scriptable): one route per tile of the home
// page, with the same rules. As little as possible: these are the only routes that the key of the
// widgets opens ("opened" excepted) (server/core/devices.ts).
//   GET  /api/widgets/<agenda|servers|school|tasks|projects|finances|favorites|jarvis>
//   POST /api/widgets/open      { page }   a widget was tapped: page the app goes to when it opens
//   POST /api/widgets/opened    → { page }   asked by the app; answered once (null: nothing asked lately)
//
// A widget may show the same answer for hours: "until" lets the phone drop by itself what is over.
import { homeFavorites } from "../../../shared/favorites.ts";
import { chf, splitLabel } from "../../../shared/finances.ts";
import { plainText } from "../../../shared/jarvis-markdown.ts";
import { summary } from "../../../shared/servers-summary.ts";
import type {
  JarvisState,
  SchoolData,
  ServersData,
  WidgetEvent,
  WidgetsFavorites,
  WidgetsFinances,
  WidgetsJarvis,
  WidgetsProjects,
  WidgetsSchool,
  WidgetsServers,
  WidgetsTasks,
} from "../../../shared/types.ts";
import { upcomingEvents } from "../../../shared/upcoming.ts";
import { config } from "../../config.ts";
import { addDays, oneHourLater, today } from "../../core/dates.ts";
import { HttpError, sendJson } from "../../core/http.ts";
import type { CockpitModule } from "../../core/module.ts";
import { buildProjects } from "../../projects/projects.ts";
import { buildSchoolData } from "../../school/school-data.ts";
import { buildToday } from "../../today.ts";
import { buildCalendar } from "../agenda/calendar.ts";
import { readFavorites } from "../favorites/index.ts";
import { buildFinances } from "../finances/index.ts";
import { monthAt, livingOf, nextItem } from "../../../shared/finances.ts";
import { readJarvis } from "../jarvis/index.ts";
import { readServers } from "../servers/index.ts";

const DAYS_AHEAD = 90; // like the main tile of the home page
const MAX_EVENTS = 8;
const MAX_ROWS = 3;
const MAX_ANSWER = 240;
/** Time to go through Scriptable and Shortcuts, the first permissions included. */
const OPEN_MS = 60_000;

/** Pure for a given vault: used by tests. */
export function widgetEvents(day: string, time: string): WidgetEvent[] {
  return upcomingEvents(buildCalendar(day, addDays(day, DAYS_AHEAD)).days, day, time)
    .slice(0, MAX_EVENTS)
    .map(({ date, start, end, title, event }) => {
      const last = event?.endDate || date;
      const lastEnd = event?.endDate ? event.end : end || (start && oneHourLater(start));
      // a start after 23:00 without an end: until midnight
      const until = lastEnd && !(last === date && start && lastEnd <= start) ? `${last}T${lastEnd}` : `${addDays(last, 1)}T00:00`;
      return { date, start, title, until };
    });
}

export const widgetServers = (data: ServersData): WidgetsServers => ({
  ...summary(data),
  machines: data.machines.map((m) => {
    const gauge = m.gauges[0];
    if (gauge && m.online && data.reachable) return { name: m.name, value: gauge.value, percent: gauge.percent };
    return { name: m.name, value: m.online === false ? "ne répond plus" : "état inconnu", percent: null };
  }),
});

export function widgetSchool(school: SchoolData, time: string): WidgetsSchool {
  const titles = new Map(school.modules.map((m) => [m.code, m.title]));
  const coming = <T extends { date: string }>(list: T[]) => list.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  const back = coming(school.modules.flatMap((m) => (m.nextCourse ? [{ code: m.code, date: m.nextCourse.date }] : [])));
  const exam = coming(
    school.modules.flatMap((m) =>
      m.exams.flatMap((x) => (x.date && !x.done && x.date >= school.today ? [{ title: `${x.name} · ${m.code}`, date: x.date }] : [])),
    ),
  );
  return {
    courses: school.week
      .flatMap((day) => day.courses.filter((c) => day.date > school.today || c.end > time).map((c) => ({ day, c })))
      .slice(0, MAX_EVENTS)
      .map(({ day, c }) => ({
        label: c.label,
        title: titles.get(c.code) ?? "",
        room: c.room,
        date: day.date,
        start: c.start,
        until: `${day.date}T${c.end}`,
      })),
    grade: school.cfc?.provisional ?? null,
    back,
    exam,
  };
}

export function widgetFinances(day: string): WidgetsFinances {
  const { months, problem } = buildFinances(day);
  const month = monthAt(months, day);
  if (!month) return { problem: problem ?? "Aucun mois dans le plan", end: "", living: null, next: null, paid: 0, toPay: 0 };
  const living = livingOf(month);
  const next = nextItem(month);
  const items = month.items.filter((i) => i.amount !== null);
  return {
    problem: null,
    end: month.end,
    living: living === null ? null : chf(living),
    next: next && { label: splitLabel(next.label)[0], amount: chf(next.amount!) },
    paid: items.filter((i) => i.done).length,
    toPay: items.length,
  };
}

/** Same words as the home tile. */
export function widgetJarvis(state: JarvisState): WidgetsJarvis {
  const last = state.exchanges.at(-1);
  const quiet = { askedAt: null };
  if (!state.reachable) return { ...quiet, text: state.error ?? "Jarvis ne répond pas." };
  if (state.pending) return { ...quiet, text: "Il attend ton accord" };
  if (state.busy) return { ...quiet, text: `Il ${state.activity || "réfléchit"}…` };
  if (!last) return { ...quiet, text: "À votre service, Monsieur." };
  return { text: plainText(last.answer).slice(0, MAX_ANSWER), askedAt: last.askedAt };
}

async function widgetTasks(): Promise<WidgetsTasks> {
  const { tasks } = await buildToday();
  return { total: tasks.length, tasks: tasks.slice(0, MAX_ROWS).map(({ title, when }) => ({ title, when })) };
}

async function widgetProjects(): Promise<WidgetsProjects> {
  const active = (await buildProjects()).projects.filter((p) => !p.archived);
  return { total: active.length, projects: active.slice(0, MAX_ROWS).map((p) => ({ name: p.name, next: p.nextStep || p.status })) };
}

const widgetFavorites = (): WidgetsFavorites => ({
  favorites: homeFavorites(readFavorites().favorites).map(({ name, url }) => ({ name, url })),
});

export const widgetsModule: CockpitModule = {
  manifest: { id: "widgets", name: "Widgets", version: "1.0.0", icon: "phone", description: "Données des widgets du téléphone." },
  registerRoutes(router) {
    const time = () => new Date().toLocaleTimeString("fr-CH", { hour: "2-digit", minute: "2-digit", timeZone: config().locale.timeZone });
    const answers: Record<string, () => unknown> = {
      agenda: () => ({ events: widgetEvents(today(), time()) }),
      servers: async () => widgetServers(await readServers()),
      school: () => widgetSchool(buildSchoolData(), time()),
      tasks: widgetTasks,
      projects: widgetProjects,
      finances: () => widgetFinances(today()),
      favorites: widgetFavorites,
      jarvis: async () => widgetJarvis(await readJarvis()),
    };
    let asked: { page: string; at: number } | null = null;
    router.post("/open", async ({ res, body }) => {
      const { page } = await body();
      if (typeof page !== "string" || !(page in answers || page === "devices")) throw new HttpError(400, "Page inconnue.");
      asked = { page, at: Date.now() };
      sendJson(res, { ok: true });
    });
    router.post("/opened", ({ res }) => {
      const page = asked && Date.now() - asked.at < OPEN_MS ? asked.page : null;
      asked = null;
      sendJson(res, { page });
    });
    for (const [name, answer] of Object.entries(answers)) router.get(`/${name}`, async ({ res }) => sendJson(res, await answer()));
  },
};
