// "dentiste mardi à 14h à Bulle" → an appointment. Pure and tested; anything it can't place in time is
// refused (null), and the interface then opens the full form instead of guessing.
import type { AgendaEventType } from "./types.ts";

export interface QuickEvent {
  type: AgendaEventType;
  title: string;
  date: string;
  start: string; // "" = whole day
  end: string;
  endDate: string;
  place: string;
  module: string;
  note: string;
}

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

/** Same length as the original, so positions found in the plain text are valid in the typed one. */
const plain = (text: string) =>
  [...text]
    .map((c) => {
      const base = c.normalize("NFD")[0].toLowerCase();
      return base.length === c.length ? base : c;
    })
    .join("")
    .replaceAll("’", "'");

const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (iso: string, days: number) => {
  const date = fromIso(iso);
  return toIso(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
};

/** Next such day of the month, this year or the next one; "" when it does not exist (31 February). */
function calendarDate(today: string, day: number, month: number, year?: number): string {
  const wanted = year === undefined ? fromIso(today).getFullYear() : year < 100 ? 2000 + year : year;
  const build = (y: number) => {
    const date = new Date(y, month - 1, day);
    return date.getMonth() === month - 1 && date.getDate() === day ? toIso(date) : "";
  };
  const iso = build(wanted);
  return year === undefined && iso && iso < today ? build(wanted + 1) : iso;
}

/** "le 29": this month, or the next month that has this day. */
function nextDayOfMonth(today: string, day: number): string {
  const { 0: y, 1: m } = today.split("-").map(Number);
  for (let i = 0; i < 12; i++) {
    const date = new Date(y, m - 1 + i, day);
    if (date.getDate() === day && toIso(date) >= today) return toIso(date);
  }
  return "";
}

const HOUR = String.raw`(\d{1,2})\s*(?:h|:)\s*(\d{2})?(?:\s*(?:heures?|min))?(?![a-z0-9])`;
const time = (hours: string, minutes?: string): string | null =>
  Number(hours) < 24 && Number(minutes ?? 0) < 60 ? `${hours.padStart(2, "0")}:${minutes ?? "00"}` : null;

export function parseQuickAdd(text: string, today: string): QuickEvent | null {
  let rest = text.trim().replace(/\s+/g, " ");
  /** Finds a pattern in the plain text and removes it from what will become the title. */
  const take = (pattern: string): RegExpExecArray | null => {
    const match = new RegExp(String.raw`(?<![a-z0-9])${pattern}`).exec(plain(rest));
    if (match) rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`.replace(/\s+/g, " ").trim();
    return match;
  };

  // Hours first: "14h" must not be read as the day 14
  let start = "",
    end = "";
  const range = take(String.raw`(?:de\s+)?${HOUR}\s*(?:a|-|–|jusqu'a)\s*${HOUR}`);
  const single = range ?? take(String.raw`(?:a\s+|des\s+|vers\s+)?${HOUR}`);
  if (single) {
    const first = time(single[1], single[2]);
    const second = range ? time(range[3], range[4]) : "";
    if (first === null || second === null || (second && second <= first)) return null;
    start = first;
    end = second;
  } else if (take(String.raw`a\s+midi(?![a-z])`)) start = "12:00";

  let date = "";
  let match: RegExpExecArray | null;
  if (take(String.raw`apres-?\s?demain(?![a-z])`)) date = addDays(today, 2);
  else if (take(String.raw`demain(?![a-z])`)) date = addDays(today, 1);
  else if (take(String.raw`aujourd'hui(?![a-z])`)) date = today;
  else if ((match = take(String.raw`dans\s+(\d{1,3})\s+(jours?|semaines?)(?![a-z])`)))
    date = addDays(today, Number(match[1]) * (match[2].startsWith("s") ? 7 : 1));
  else {
    const weekday = `(?:${WEEKDAYS.join("|")})`;
    if ((match = take(String.raw`(?:${weekday}\s+)?(?:le\s+)?(\d{1,2})(?:er)?\s+(${MONTHS.join("|")})(?:\s+(\d{4}))?(?![a-z0-9])`)))
      date = calendarDate(today, Number(match[1]), MONTHS.indexOf(match[2]) + 1, match[3] ? Number(match[3]) : undefined);
    else if ((match = take(String.raw`(?:${weekday}\s+)?(?:le\s+)?(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2}))?(?![0-9])\.?`)))
      date = calendarDate(today, Number(match[1]), Number(match[2]), match[3] ? Number(match[3]) : undefined);
    else if ((match = take(String.raw`(?:${weekday}\s+(?:le\s+)?|le\s+)(\d{1,2})(?:er)?(?![a-z0-9])`)))
      date = nextDayOfMonth(today, Number(match[1]));
    else if ((match = take(String.raw`(?:ce\s+)?(${WEEKDAYS.join("|")})(?:\s+(prochain))?(?![a-z])`))) {
      // "mardi" is the next Tuesday, never today
      const gap = (WEEKDAYS.indexOf(match[1]) - fromIso(today).getDay() + 7) % 7 || 7;
      date = addDays(today, gap);
    }
    if (!date) return null;
  }

  // "à Bulle", "chez Pauline" at the end: the place (capital letter needed after "à", to keep "rendez-vous à trois")
  let place = "";
  const placeMatch = /\s(?:[àÀ]\s+(?=\p{Lu})|(?=chez\s))(.{2,60})$/u.exec(rest);
  if (placeMatch) {
    place = placeMatch[1].trim();
    rest = rest.slice(0, placeMatch.index);
  }

  const module = /(?<![a-z0-9])m\d{3}(?!\d)/i.exec(rest)?.[0].toUpperCase() ?? "";
  const exam = /(?<![a-z])(examen|test|eval|evaluation|tdc)(?![a-z])/.test(plain(rest));
  if (exam && module) rest = rest.replace(new RegExp(module, "i"), " ");
  const title = rest
    .replace(/\s+/g, " ")
    .replace(/^[\s,:;.-]+|[\s,:;.-]+$/g, "")
    .replace(/\s(?:le|à|de|du|en)$/i, "");
  if (!title) return null;
  return {
    type: exam ? "exam" : "appointment",
    title: title.charAt(0).toUpperCase() + title.slice(1),
    date,
    start,
    end,
    endDate: "",
    place: place.charAt(0).toUpperCase() + place.slice(1),
    module: exam ? module : "",
    note: "",
  };
}
