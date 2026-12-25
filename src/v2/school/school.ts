// Pure logic of the school pages. Tested.
import type { SchoolData, SchoolModule, Semester, Sequence } from "../../../shared/types.ts";

/** "2.1" for the note "Séquence 2.1 …" (one note per PDF), otherwise the number of the sequence. */
export function sequenceLabel(sequence: Pick<Sequence, "number" | "link">): string {
  let link = sequence.link;
  try {
    link = decodeURIComponent(link);
  } catch {
    /* malformed link: the number is enough */
  }
  return /séquence (\d+(?:\.\d+)+)(?!\d)/i.exec(link.normalize("NFC"))?.[1] ?? String(sequence.number);
}

export interface ModuleGroups {
  /** Modules with courses now or to come, the closest first. */
  current: SchoolModule[];
  /** Every other one, by year, from the first to the last. */
  years: { name: string; done: boolean; modules: SchoolModule[] }[];
}

export function groupModules(modules: readonly SchoolModule[]): ModuleGroups {
  const isCurrent = (m: SchoolModule) => !m.finished && (m.active || m.nextCourse !== null);
  const when = (m: SchoolModule) => (m.nextCourse ? `${m.nextCourse.date} ${m.nextCourse.start}` : "");
  const current = modules.filter(isCurrent).sort((a, b) => when(a).localeCompare(when(b)) || a.code.localeCompare(b.code));
  const others = modules.filter((m) => !isCurrent(m));
  const names = [...new Set(others.map((m) => m.year))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
  return {
    current,
    years: names.map((name) => {
      const group = others.filter((m) => m.year === name).sort((a, b) => a.code.localeCompare(b.code));
      return { name, done: group.every((m) => m.finished || m.sequences.length > 0), modules: group };
    }),
  };
}

export const SCHOOL_TABS = [
  { id: "week", label: "Semaine" },
  { id: "modules", label: "Modules" },
  { id: "grades", label: "Notes" },
  { id: "drive", label: "Drive" },
] as const;
export type SchoolTab = (typeof SCHOOL_TABS)[number]["id"];

/** Tab asked for; without one, the week when there are courses, otherwise the grades. */
export const schoolTab = (asked: string | null, data: Pick<SchoolData, "week"> | null): SchoolTab | null =>
  SCHOOL_TABS.find((t) => t.id === asked)?.id ??
  (data ? (data.week.some((d) => d.courses.length || d.exams.length) ? "week" : "grades") : null);

/** 5.25 → "5,25", 5 → "5" */
export const grade = (value: number): string => String(Math.round(value * 100) / 100).replace(".", ",");

/** "2ème année · 1er semestre" → "2A S1" */
export const shortSemester = (name: string): string => name.replace(/(\d)(?:ère|ème) année · (\d)(?:er|ème) semestre/, "$1A S$2");

/** "2ème année · 1er semestre" → "2ème année, semestre 1" */
export const semesterName = (name: string): string => name.replace(/ · (\d)(?:er|ème) semestre/, ", semestre $1");

/** Averages of the subjects that go on (Maths, English…): graded in the last semester and at least once before. */
export const followedSubjects = (semesters: readonly Semester[]): { subject: string; points: (number | null)[] }[] =>
  (semesters.at(-1)?.subjects ?? [])
    .map(({ subject }) => ({ subject, points: semesters.map((s) => s.subjects.find((x) => x.subject === subject)?.average ?? null) }))
    .filter(({ points }) => points.filter((p) => p !== null).length >= 2);
