// Rules of the swipe between the pages of the navigation bar (phone). Pure: tested. The gesture is in useSwipe.ts.

/** Same order as the bar. */
export const TABS = ["home", "apps", "jarvis", "organize"] as const;
export type Tab = (typeof TABS)[number];

/** Place of a page in the bar. An app (agenda, finances…) stands where "Applis" is: home on its left, Jarvis on its right. */
export function placeOf(page: string): number {
  const place = (TABS as readonly string[]).indexOf(page);
  return place < 0 ? TABS.indexOf("apps") : place;
}

/** Finger going left (dx < 0): the page on the right comes. */
export const neighbourOf = (page: string, dx: number): Tab | null => TABS[placeOf(page) + (dx < 0 ? 1 : -1)] ?? null;

const START = 10; // px before deciding what the finger does
/** "swipe" once the finger clearly goes sideways, "scroll" when it does not, null: too early to tell. */
export function intentOf(dx: number, dy: number): "swipe" | "scroll" | null {
  if (Math.hypot(dx, dy) < START) return null;
  return Math.abs(dx) > Math.abs(dy) * 1.3 ? "swipe" : "scroll";
}

/** Where the page is while the finger moves: it resists when there is nothing on that side. */
export function pagePosition(dx: number, width: number, blocked: boolean): number {
  const kept = Math.max(-width, Math.min(width, dx));
  return blocked ? kept * 0.22 : kept;
}

const FAR = 0.35; // share of the width
const FAST = 0.4; // px per ms
/** Finger lifted: whether the other page stays. A quick flick is enough; a flick back cancels. */
export function goesThrough(dx: number, width: number, speed: number): boolean {
  const same = Math.sign(speed) === Math.sign(dx);
  if (Math.abs(speed) > FAST) return same;
  return Math.abs(dx) > width * FAR;
}

/** The bubble gets longer halfway between two tabs, like a drop. */
export const stretchAt = (position: number): number => 1 + 0.28 * Math.sin(Math.PI * Math.abs(position - Math.round(position)));
