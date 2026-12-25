// French dates and times of the v2 interface.
import { daysBetween, parseDate, weekdayName } from "../utils.ts";

/** "13:00" → "13 h", "07:55" → "7 h 55" */
export function hour(time: string): string {
  const [h, m] = time.split(":");
  return `${Number(h)} h${m === "00" ? "" : ` ${m}`}`;
}

/** Hours of an event: "de 13 h à 15 h", "dès 13 h", "toute la journée" */
export const hours = (start: string, end = ""): string =>
  !start ? "toute la journée" : end ? `de ${hour(start)} à ${hour(end)}` : `dès ${hour(start)}`;

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "2026-12-25" or a full date-time → "25 déc.", with the year when it is not the current one */
export function shortDate(iso: string): string {
  const date = parseDate(iso.slice(0, 10));
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString("fr-CH", { day: "numeric", month: "short", year });
}

/** "aujourd'hui", "demain", "dimanche", "lun. 8 mars" further away */
export function dayName(today: string, date: string): string {
  const gap = daysBetween(today, date);
  if (gap === 0) return "aujourd'hui";
  if (gap === 1) return "demain";
  if (gap > 1 && gap < 7) return weekdayName(parseDate(date));
  return parseDate(date).toLocaleDateString("fr-CH", { weekday: "short", day: "numeric", month: "long" });
}
