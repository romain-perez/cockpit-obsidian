// Data of the phone widgets (public/cockpit-widget.js, run by the app Scriptable). Read only, and as little as
// possible: these are the only routes that the key of a widget opens (server/core/devices.ts).
//   GET /api/widgets/agenda   { events }   next appointments and exams, not the courses
//
// A widget may show the same answer for hours: "until" lets the phone drop by itself what is over.
import type { WidgetEvent } from "../../../shared/types.ts";
import { upcomingEvents } from "../../../shared/upcoming.ts";
import { config } from "../../config.ts";
import { addDays, oneHourLater, today } from "../../core/dates.ts";
import { sendJson } from "../../core/http.ts";
import type { CockpitModule } from "../../core/module.ts";
import { buildCalendar } from "../agenda/calendar.ts";

const DAYS_AHEAD = 90; // like the main tile of the home page
const MAX_EVENTS = 8;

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

export const widgetsModule: CockpitModule = {
  manifest: { id: "widgets", name: "Widgets", version: "1.0.0", icon: "phone", description: "Données des widgets du téléphone." },
  registerRoutes(router) {
    router.get("/agenda", ({ res }) => {
      const time = new Date().toLocaleTimeString("fr-CH", { hour: "2-digit", minute: "2-digit", timeZone: config().locale.timeZone });
      sendJson(res, { events: widgetEvents(today(), time) });
    });
  },
};
