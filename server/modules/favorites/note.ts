// Text of the favorites note: one "## heading" per group, one "- [Name](address)" per favorite, a star when it is
// shown on the home page. Everything else in the note is kept as it is. Pure: tested.
import { stableNumber } from "../../core/hash.ts";
import { MAX_GROUP, MAX_NAME, normalizeUrl, type Favorite } from "../../../shared/favorites.ts";

export const DEFAULT_GROUP = "Divers";
const STAR = "⭐";
const LINE = /^(\s*[-*]\s+)\[([^\]]+)\]\((\S+?)\)(.*)$/;

export type FavoriteFields = Omit<Favorite, "id">;

const template = (today: string) => `---
tags:
  - favoris
created: ${today}
---
# Favoris

Liens affichés dans l'appli Favoris du Cockpit. Un titre par groupe, une ligne par lien ; ${STAR} à la fin : aussi sur l'accueil.
Tu peux modifier cette note à la main.
`;

/** The address identifies a favorite: the same one can't be there twice. */
export const favoriteId = (url: string): string => stableNumber(url).toString(36);

interface Row extends Favorite {
  line: number;
  bullet: string;
  /** What follows the link in the note, without the star: kept when the line is rewritten. */
  rest: string;
}

function rowsOf(lines: string[]): Row[] {
  const rows: Row[] = [];
  let group = DEFAULT_GROUP;
  let code = false;
  lines.forEach((text, line) => {
    if (/^\s*```/.test(text)) code = !code;
    if (code) return;
    const heading = /^##\s+(.+?)\s*$/.exec(text);
    if (heading) group = heading[1];
    const match = LINE.exec(text);
    const url = match && normalizeUrl(match[3]);
    if (!match || !url) return;
    const id = favoriteId(url);
    if (rows.some((r) => r.id === id)) return; // written twice by hand: the first one counts
    const pinned = match[4].includes(STAR);
    rows.push({ id, group, name: match[2], url, pinned, line, bullet: match[1], rest: match[4].replace(STAR, "").trimEnd() });
  });
  return rows;
}

export const parseFavorites = (text: string): Favorite[] =>
  rowsOf(text.split("\n")).map(({ id, group, name, url, pinned }) => ({ id, group, name, url, pinned }));

const render = (f: FavoriteFields, bullet = "- ", rest = ""): string =>
  `${bullet}[${f.name}](${f.url})${rest}${f.pinned ? ` ${STAR}` : ""}`;

const clean = (value: unknown, max: number): string =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").replaceAll("[", "(").replaceAll("]", ")").replaceAll(STAR, "").trim().slice(0, max).trim()
    : "";

/** Fields ready to be written, or what is wrong with them. */
export function checkFields(raw: Record<string, unknown>): { fields: FavoriteFields } | { error: string } {
  const url = typeof raw.url === "string" ? normalizeUrl(raw.url) : null;
  if (!url) return { error: "Adresse invalide (exemple : https://github.com)." };
  const name = clean(raw.name, MAX_NAME);
  if (!name) return { error: "Il faut un nom." };
  return { fields: { url, name, group: clean(raw.group, MAX_GROUP).replace(/^#+\s*/, "") || DEFAULT_GROUP, pinned: raw.pinned === true } };
}

/** Where a new line of this group goes; creates the heading at the end of the note if needed. */
function endOfGroup(lines: string[], group: string): number {
  const rows = rowsOf(lines).filter((r) => r.group === group);
  if (rows.length) return rows.at(-1)!.line + 1;
  const heading = lines.findIndex((l) => /^##\s+(.+?)\s*$/.exec(l)?.[1] === group);
  if (heading >= 0) {
    if (lines[heading + 1]?.trim() !== "") lines.splice(heading + 1, 0, "");
    return heading + 2;
  }
  while (lines.length && !lines.at(-1)!.trim()) lines.pop();
  lines.push("", `## ${group}`, "", "");
  return lines.length - 1;
}

/** Removes a line, and the heading of its group when nothing is left under it. */
function dropLine(lines: string[], at: number): void {
  lines.splice(at, 1);
  let above = at - 1;
  while (above >= 0 && !lines[above].trim()) above--;
  let below = at;
  while (below < lines.length && !lines[below].trim()) below++;
  if (above >= 0 && /^##\s/.test(lines[above]) && (below === lines.length || /^#{1,2}\s/.test(lines[below]))) {
    lines.splice(above, below - above);
  }
}

export function addFavorite(current: string | null, fields: FavoriteFields, today: string): string | null {
  const lines = (current ?? template(today)).split("\n");
  if (rowsOf(lines).some((r) => r.id === favoriteId(fields.url))) return null;
  lines.splice(endOfGroup(lines, fields.group), 0, render(fields));
  return finish(lines);
}

export function updateFavorite(current: string, id: string, fields: FavoriteFields): string | "missing" | "duplicate" {
  const lines = current.split("\n");
  const rows = rowsOf(lines);
  const row = rows.find((r) => r.id === id);
  if (!row) return "missing";
  const newId = favoriteId(fields.url);
  if (newId !== id && rows.some((r) => r.id === newId)) return "duplicate";
  if (fields.group === row.group) lines[row.line] = render(fields, row.bullet, row.rest);
  else {
    dropLine(lines, row.line);
    lines.splice(endOfGroup(lines, fields.group), 0, render(fields, "- ", row.rest));
  }
  return finish(lines);
}

export function removeFavorite(current: string, id: string): string | null {
  const lines = current.split("\n");
  const row = rowsOf(lines).find((r) => r.id === id);
  if (!row) return null;
  dropLine(lines, row.line);
  return finish(lines);
}

/** Puts a favorite right before (or after) another one, in the group of that one. */
export function placeFavorite(current: string, id: string, targetId: string, after: boolean): string | null {
  const lines = current.split("\n");
  const rows = rowsOf(lines);
  const row = rows.find((r) => r.id === id);
  if (!row || id === targetId || !rows.some((r) => r.id === targetId)) return null;
  const text = lines[row.line];
  dropLine(lines, row.line);
  const target = rowsOf(lines).find((r) => r.id === targetId)!;
  lines.splice(target.line + (after ? 1 : 0), 0, text);
  return finish(lines);
}

const finish = (lines: string[]): string => `${lines.join("\n").trimEnd()}\n`;
