// Favorites: address and name checks shared by the server (what it writes) and the interface (what it proposes).
// Pure functions.

export interface Favorite {
  id: string;
  group: string;
  name: string;
  url: string;
  pinned: boolean; // shown on the home page
}

export const MAX_NAME = 60;
export const MAX_GROUP = 40;
const MAX_URL = 1000;

/** At home there is no certificate: http by default for these, https for everything else. */
const LOCAL_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[^.:/]+(:\d+)?(\/|$)|[^/]+\.(local|lan|home)(:|\/|$))/i;

/**
 * "github.com" → "https://github.com/". Null when it is not a web address: never javascript:, file:… which would
 * run or open something on the computer.
 */
export function normalizeUrl(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text) || text.length > MAX_URL) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  if (!hasScheme && /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)) return null; // javascript:…, mailto:…
  try {
    const url = new URL(hasScheme ? text : `${LOCAL_HOST.test(text) ? "http" : "https"}://${text}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null; // a password has nothing to do in a note
    // Parentheses would end the Markdown link
    return url.href.replaceAll("(", "%28").replaceAll(")", "%29");
  } catch {
    return null;
  }
}

/** True when what is typed in the search field is an address to add rather than words to look for. */
export const looksLikeUrl = (typed: string): boolean =>
  (/^https?:\/\/\S+$/i.test(typed.trim()) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(typed.trim())) && normalizeUrl(typed) !== null;

/** "https://www.github.com/x" → "github.com" */
export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Name proposed for an address: "https://docs.docker.com/x" → "Docker", "http://192.168.1.2:8090" → the host. */
export function nameFromUrl(url: string): string {
  const host = hostOf(url);
  const parts = host.split(":")[0].split(".");
  if (parts.length < 2 || /^\d+$/.test(parts.at(-1)!)) return host;
  const name = parts.at(-2)!;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export const HOME_FAVORITES = 8;
/** Home page: the starred ones, or the first ones as long as none is. */
export function homeFavorites(favorites: readonly Favorite[]): Favorite[] {
  const pinned = favorites.filter((f) => f.pinned);
  return (pinned.length ? pinned : favorites).slice(0, HOME_FAVORITES);
}
