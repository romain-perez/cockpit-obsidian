// Next events of the agenda (shared with the server, for the phone widgets) and weeks of a month. Pure: tested.
export { eventsOfDay, upcomingEvents, type Upcoming } from "../../../shared/upcoming.ts";

/** Weeks shown for a month (Monday first): only those that contain days of the month. */
export function monthDays(year: number, month: number): Date[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const length = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => new Date(year, month, 1 - lead + i));
}
