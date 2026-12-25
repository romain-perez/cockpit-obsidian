// Next events of the agenda (appointments and exams, not the courses). Pure: tested.
import type { AgendaEvent, CalendarDay } from "../../../shared/types.ts";

export interface Upcoming {
  key: string;
  date: string;
  start: string;
  end: string;
  title: string;
  place: string;
  exam: boolean;
  event: AgendaEvent | null;
  link: string | null;
}

/** Without an end time, an event stays "in progress" for an hour. */
const DEFAULT_MINUTES = 60;
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Exams and appointments of a day, whole-day ones first, then by time. */
export function eventsOfDay(day: CalendarDay): Upcoming[] {
  const exams = day.exams.map((x) => ({
    key: x.agendaId ?? `exam-${x.title}`,
    date: day.date,
    start: x.start,
    end: x.event?.end ?? "",
    title: x.title,
    place: x.event?.place ?? "",
    exam: true,
    event: x.event,
    link: x.link,
  }));
  const appointments = day.events.map((x) => ({
    key: x.id,
    date: day.date,
    // over several days: the start counts on the first day, the end on the last one
    start: x.endDate && x.date !== day.date ? "" : x.start,
    end: x.endDate && x.endDate !== day.date ? "" : x.end,
    title: x.title,
    place: x.place,
    exam: false,
    event: x,
    link: null,
  }));
  return [...exams, ...appointments].sort((a, b) => a.start.localeCompare(b.start));
}

/** Events not finished yet, each one once (an event over several days appears on its first remaining day). */
export function upcomingEvents(days: readonly CalendarDay[], today: string, now: string): Upcoming[] {
  const seen = new Set<string>();
  const result: Upcoming[] = [];
  for (const day of days) {
    if (day.date < today) continue;
    for (const item of eventsOfDay(day)) {
      if (seen.has(item.key)) continue;
      const lastDay = !item.event?.endDate || item.event.endDate === day.date;
      const finish = item.end ? minutes(item.end) : item.start ? minutes(item.start) + DEFAULT_MINUTES : 24 * 60;
      if (day.date === today && lastDay && finish <= minutes(now)) continue;
      seen.add(item.key);
      result.push(item);
    }
  }
  return result;
}

/** Weeks shown for a month (Monday first): only those that contain days of the month. */
export function monthDays(year: number, month: number): Date[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const length = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => new Date(year, month, 1 - lead + i));
}
