// Arrangement of the home tiles (v2 interface). Pure functions, used by the server (checks what it stores)
// and by the interface (adds the tiles that appeared since). One arrangement per kind of screen.

export type Screen = "phone" | "desktop";
export const SCREENS: readonly Screen[] = ["phone", "desktop"];
export const isScreen = (value: unknown): value is Screen => SCREENS.includes(value as Screen);

export type TileSize = "small" | "wide"; // one or two columns

export interface TilePlacement {
  id: string;
  size: TileSize;
  hidden: boolean;
}

/** Order of the list = order on the screen. */
export type HomeLayout = TilePlacement[];

const TILE_ID = /^[a-z][a-z0-9-]{0,31}$/;
const MAX_TILES = 40;

/** Reads an arrangement received from a client or from the state file; null when it is not one. */
export function parseLayout(value: unknown): HomeLayout | null {
  if (!Array.isArray(value) || value.length > MAX_TILES) return null;
  const layout: HomeLayout = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const { id, size, hidden } = item as Record<string, unknown>;
    if (typeof id !== "string" || !TILE_ID.test(id) || layout.some((t) => t.id === id)) return null;
    if ((size !== "small" && size !== "wide") || typeof hidden !== "boolean") return null;
    layout.push({ id, size, hidden });
  }
  return layout;
}

/** The saved arrangement, without the tiles that no longer exist, followed by the new ones (at their default size). */
export function completeLayout(saved: HomeLayout | null, defaults: HomeLayout): HomeLayout {
  if (!saved) return defaults;
  const known = saved.filter((t) => defaults.some((d) => d.id === t.id));
  return [...known, ...defaults.filter((d) => !known.some((t) => t.id === d.id))];
}

/** Moves a tile before (-1) or after (+1) its visible neighbour: hidden tiles are skipped. */
export function moveTile(layout: HomeLayout, id: string, step: -1 | 1): HomeLayout {
  const visible = layout.filter((t) => !t.hidden);
  const index = visible.findIndex((t) => t.id === id);
  const neighbour = visible[index + step];
  return index < 0 || !neighbour ? layout : placeTile(layout, id, neighbour.id, step === 1);
}

/** Puts a tile right before (or after) another one (drag and drop). */
export function placeTile(layout: HomeLayout, id: string, targetId: string, after: boolean): HomeLayout {
  const tile = layout.find((t) => t.id === id);
  if (!tile || id === targetId || !layout.some((t) => t.id === targetId)) return layout;
  const others = layout.filter((t) => t.id !== id);
  const at = others.findIndex((t) => t.id === targetId) + (after ? 1 : 0);
  return [...others.slice(0, at), tile, ...others.slice(at)];
}

/** Changes the size of a tile, or hides / shows it. */
export const changeTile = (layout: HomeLayout, id: string, change: Partial<Omit<TilePlacement, "id">>): HomeLayout =>
  layout.map((t) => (t.id === id ? { ...t, ...change } : t));
