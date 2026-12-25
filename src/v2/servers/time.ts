// Moments and durations of the servers pages, from epochs in seconds. Pure: tested.
import { daysBetween, toIsoDate } from "../../utils.ts";
import { hour, shortDate } from "../format.ts";

/** "aujourd'hui, 3 h 40", "hier, 3 h 40", "23 déc., 3 h 40" */
export function moment(epoch: number, now: Date): string {
  const date = new Date(epoch * 1000);
  const gap = daysBetween(toIsoDate(date), toIsoDate(now));
  const day = gap === 0 ? "aujourd'hui" : gap === 1 ? "hier" : shortDate(toIsoDate(date));
  return `${day}, ${clock(epoch)}`;
}

/** "3 h 40" */
export function clock(epoch: number): string {
  const date = new Date(epoch * 1000);
  return hour(`${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`);
}

/** "12 min", "23 h", "9 jours" */
export function duration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h` : `${Math.floor(hours / 24)} jours`;
}

/** "hier, de 8 h 54 à 9 h 10", "depuis 14 h 32", "depuis hier, 22 h", "23 déc., 22 h → hier, 6 h" */
export function period(start: number, end: number | null, now: Date): string {
  const day = (epoch: number) => toIsoDate(new Date(epoch * 1000));
  if (end === null) return `depuis ${day(start) === toIsoDate(now) ? clock(start) : moment(start, now)}`;
  if (day(start) !== day(end)) return `${moment(start, now)} → ${moment(end, now)}`;
  return `${moment(start, now).split(", ")[0]}, de ${clock(start)} à ${clock(end)}`;
}
