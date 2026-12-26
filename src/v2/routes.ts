// Addresses of the interface: #agenda/2026-12-27, #school/grades, #apps… (nothing: the home page).
const PAGES = [
  "home",
  "agenda",
  "tasks",
  "school",
  "projects",
  "notes",
  "servers",
  "favorites",
  "finances",
  "devices",
  "apps",
  "jarvis",
  "organize",
] as const;
export type Page = (typeof PAGES)[number];

export interface Route {
  page: Page;
  /** Tab of the page, not checked here (each page knows its own). */
  tab: string | null;
  /** Day shown by the agenda. */
  date: string | null;
  /** Opens the form directly ("Ajouter" of the home page). */
  add: boolean;
}

/** Addresses of the former interface, still in bookmarks and notes. */
const FORMER: Record<string, string> = {
  today: "home",
  "today/calendar": "agenda",
  "today/tasks": "tasks",
  "today/journal": "notes",
  "today/activity": "projects/activity",
  "school/stats": "school/grades",
  "school/tasks": "tasks",
  "school/refcards": "school/modules",
  "projects/list": "projects",
  "projects/others": "projects/folders",
  personal: "notes/folders",
  "personal/recent": "notes/recent",
};

export function parseRoute(hash: string): Route {
  const asked = hash.replace(/^#/, "");
  const [first, ...rest] = (FORMER[asked] ?? asked).split("/");
  const page = PAGES.find((p) => p === first) ?? "home";
  return { page, tab: rest[0] ?? null, date: rest.find((part) => /^\d{4}-\d{2}-\d{2}$/.test(part)) ?? null, add: rest.includes("add") };
}

export const agendaLink = (date?: string, add = false) => `#agenda${date ? `/${date}` : ""}${add ? "/add" : ""}`;
