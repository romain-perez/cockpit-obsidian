// Addresses of the v2 interface: #agenda/2026-12-27, #school/grades, #apps… (nothing: the home page).
import { useEffect, useState } from "react";

const PAGES = ["home", "agenda", "tasks", "school", "projects", "notes", "servers", "apps", "jarvis", "organize"] as const;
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

export function parseRoute(hash: string): Route {
  const [first, ...rest] = hash.replace(/^#/, "").split("/");
  const page = PAGES.find((p) => p === first) ?? "home";
  return { page, tab: rest[0] ?? null, date: rest.find((part) => /^\d{4}-\d{2}-\d{2}$/.test(part)) ?? null, add: rest.includes("add") };
}

export const agendaLink = (date?: string, add = false) => `#agenda${date ? `/${date}` : ""}${add ? "/add" : ""}`;

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const update = () => setRoute(parseRoute(location.hash));
    addEventListener("hashchange", update);
    return () => removeEventListener("hashchange", update);
  }, []);
  return route;
}
