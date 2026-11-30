// Routing: <space>/<view> (e.g. school/stats), kept by the host (address of the page, or the Obsidian tab).
import { host } from "./host.ts";

export type Space = "today" | "school" | "projects" | "personal";

export const VIEWS: Record<Space, string[]> = {
  today: ["home", "calendar", "tasks", "journal", "activity"],
  school: ["home", "week", "tasks", "modules", "stats", "refcards", "drive"],
  projects: ["home", "list", "others", "activity"],
  personal: ["folders", "recent"],
};

export interface Route {
  space: Space;
  view: string;
}

export function readRoute(): Route {
  const [first, second] = host().readRoute().split("/");
  if (first in VIEWS) {
    const space = first as Space;
    return { space, view: VIEWS[space].includes(second) ? second : VIEWS[space][0] };
  }
  return { space: "today", view: "home" };
}

export function writeRoute({ space, view }: Route): void {
  host().writeRoute(space === "today" && view === "home" ? "" : `${space}${view === VIEWS[space][0] ? "" : `/${view}`}`);
}
