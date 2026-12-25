// Interface helpers: French dates.

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const SHORT_WEEKDAYS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
export const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

/** "YYYY-MM-DD" → local Date */
export function parseDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Local Date → "YYYY-MM-DD" */
export const toIsoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const daysBetween = (from: string, to: string): number =>
  Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000);
export const shortWeekday = (isoDate: string) => SHORT_WEEKDAYS[parseDate(isoDate).getDay()];
export const weekdayName = (date: Date) => WEEKDAYS[date.getDay()];
export const dayOfMonth = (isoDate: string) => parseDate(isoDate).getDate();

/** Date a number of days later (or earlier) */
export const addDaysIso = (isoDate: string, days: number): string => {
  const date = parseDate(isoDate);
  return toIsoDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
};

/** "du 21 au 27 décembre", "du 30 novembre au 2 décembre" */
export function periodLabel(from: string, to: string): string {
  const [a, b] = [parseDate(from), parseDate(to)];
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  return `du ${a.getDate()}${sameMonth ? "" : ` ${MONTHS[a.getMonth()]}`} au ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}

/** "mardi 17 novembre" */
export const longDate = (date: Date): string => `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;

/** "Aujourd'hui", "Demain", "Jeudi 19" */
export function relativeDayName(today: string, isoDate: string): string {
  const gap = daysBetween(today, isoDate);
  if (gap === 0) return "Aujourd'hui";
  if (gap === 1) return "Demain";
  const date = parseDate(isoDate);
  const name = WEEKDAYS[date.getDay()];
  return `${name.charAt(0).toUpperCase() + name.slice(1)} ${date.getDate()}`;
}

export const plural = (count: number, singular: string, pluralForm = `${singular}s`) => `${count} ${count > 1 ? pluralForm : singular}`;
