// Pure logic of the favorites pages. Tested.
import { hostOf, type Favorite } from "../../../shared/favorites.ts";

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Favorites holding every word, in the name, the group or the address; those whose name starts with it first. */
export function matchFavorites(favorites: readonly Favorite[], query: string): Favorite[] {
  const words = plain(query.replace(/^https?:\/\//i, ""))
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [...favorites];
  const found = favorites.filter((f) => {
    const text = plain(`${f.name} ${f.group} ${f.url}`);
    return words.every((w) => text.includes(w));
  });
  const starts = (f: Favorite) => plain(f.name).startsWith(words[0]);
  return [...found.filter(starts), ...found.filter((f) => !starts(f))];
}

/** By group, in the order of the note. */
export function byGroup(favorites: readonly Favorite[]): { name: string; favorites: Favorite[] }[] {
  const names = [...new Set(favorites.map((f) => f.group))];
  return names.map((name) => ({ name, favorites: favorites.filter((f) => f.group === name) }));
}

export const HOME_FAVORITES = 8;
/** Home page: the starred ones, or the first ones as long as none is. */
export function homeFavorites(favorites: readonly Favorite[]): Favorite[] {
  const pinned = favorites.filter((f) => f.pinned);
  return (pinned.length ? pinned : favorites).slice(0, HOME_FAVORITES);
}

const TONES = 7;
/** Always the same color for a site (theme: --tone-0 to --tone-6). */
export function toneOf(url: string): number {
  let hash = 2166136261;
  for (const char of hostOf(url)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822519); // spreads close names over the colors
  return ((hash ^ (hash >>> 13)) >>> 0) % TONES;
}
export const initialOf = (name: string): string => (/[\p{L}\p{N}]/u.exec(name)?.[0] ?? "•").toUpperCase();
