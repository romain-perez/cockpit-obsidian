// Pure helpers of the Obsidian plugin (no Obsidian, no React): tested by test/obsidian-plugin.test.ts.
import type { SchoolDay, SchoolModule, Task, WidgetCourse } from "../../../shared/types.ts";

/** Note path (without ".md") of an obsidian://open link, or null if the link is for another vault or is not a note link. */
export function notePathFromLink(link: string, vaultName: string): string | null {
  if (!link.startsWith("obsidian://open?")) return null;
  const params = new URLSearchParams(link.slice("obsidian://open?".length));
  const file = params.get("file");
  if (!file || params.get("vault") !== vaultName) return null;
  return file;
}

/** Where a non-note link of the interface goes: web pages as they are, server pages ("/api/…") on the server, nothing else. */
export function resolveExternalLink(href: string, serverUrl: string): string | null {
  if (/^https?:\/\//.test(href)) return href;
  if (href.startsWith("/")) return `${serverUrl}${href}`;
  return null;
}

/** Remaining time of a course: "2:48" (hours:minutes), "0:05". */
export function remainingLabel(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/** Progress ring: dash length and offset of the arc for a progress between 0 and 1. */
export function ringArc(progress: number, radius: number): { length: number; offset: number } {
  const length = 2 * Math.PI * radius;
  const clamped = Math.min(1, Math.max(0, progress));
  return { length, offset: length * (1 - clamped) };
}

/** Full title of a module ("Développer un logiciel…"), or the course label for other courses. */
export const courseTitle = (course: Pick<WidgetCourse, "code" | "label">, modules: Pick<SchoolModule, "code" | "title">[]): string =>
  modules.find((m) => m.code === course.code)?.title ?? course.label;

/** The next school days to show: weekdays only, from today, at most `count`. */
export function schoolDays(week: SchoolDay[], count = 5): SchoolDay[] {
  return week
    .filter((day) => {
      const weekday = new Date(`${day.date}T12:00:00`).getDay();
      return weekday !== 0 && weekday !== 6;
    })
    .slice(0, count);
}

const DAYS = ["DIM", "LUN", "MAR", "MER", "JEU", "VEN", "SAM"];
/** "LUN 30" */
export const dayLabel = (isoDate: string): string => {
  const date = new Date(`${isoDate}T12:00:00`);
  return `${DAYS[date.getDay()]} ${String(date.getDate()).padStart(2, "0")}`;
};

/** "TDC · M347" → "TDC" (the module is shown by the day's course). */
export const examShort = (exam: string): string => exam.split(" · ")[0];

/** Position of a CFC grade on the 4 to 6 scale, in % (clamped). */
export const gradePosition = (grade: number): number => Math.min(100, Math.max(0, ((grade - 4) / 2) * 100));

/** Tasks shown in the HUD: urgent first (stable order otherwise), at most `count`. */
export function visibleTasks(tasks: Task[], count = 6): { shown: Task[]; more: number } {
  const order = { urgent: 0, warning: 1, info: 2 } as const;
  const sorted = tasks
    .map((task, index) => ({ task, index }))
    .sort((a, b) => order[a.task.severity] - order[b.task.severity] || a.index - b.index);
  return { shown: sorted.slice(0, count).map((x) => x.task), more: Math.max(0, tasks.length - count) };
}

/** "09:12" */
export const clockLabel = (date: Date): string =>
  `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** "lundi 30 novembre" */
export const longDate = (date: Date): string => `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
