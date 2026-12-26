// Favorites module: web links kept in a note of the vault (config: vault.favoritesFile), by group.
//   GET  /api/favorites          { favorites, link }                 link: opens the note in Obsidian
//   POST /api/favorites          { url, name, group, pinned }
//   POST /api/favorites/update   { id, url, name, group, pinned }
//   POST /api/favorites/place    { id, target, after }               order, possibly in another group
//   POST /api/favorites/remove   { id }
// Every POST answers with the new list. The note is written through safe-write only.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "../../config.ts";
import { today } from "../../core/dates.ts";
import { HttpError, sendJson } from "../../core/http.ts";
import { obsidianLink } from "../../core/markdown.ts";
import type { CockpitModule } from "../../core/module.ts";
import { updateFile } from "../../core/safe-write.ts";
import type { FavoritesData } from "../../../shared/types.ts";
import { addFavorite, checkFields, parseFavorites, placeFavorite, removeFavorite, updateFavorite } from "./note.ts";

const notePath = () => join(config().vault.path, config().vault.favoritesFile);

export function readFavorites(): FavoritesData {
  const path = notePath();
  return {
    favorites: existsSync(path) ? parseFavorites(readFileSync(path, "utf8")) : [],
    link: existsSync(path) ? obsidianLink(config().vault.favoritesFile) : null,
  };
}

/** `change` gets the text of the note (null: no note yet) and returns the new one, or throws an HttpError. */
async function write(change: (text: string | null) => string): Promise<FavoritesData> {
  await updateFile(notePath(), (text) => ({ content: change(text), value: undefined }));
  return readFavorites();
}

const MISSING = "Favori introuvable : la note a peut-être changé.";
const DUPLICATE = "Cette adresse est déjà dans tes favoris.";

export const favoritesModule: CockpitModule = {
  manifest: {
    id: "favorites",
    name: "Favoris",
    version: "1.0.0",
    icon: "star",
    description: "Liens internet, par groupe.",
  },
  registerRoutes(router) {
    const fieldsOf = (raw: Record<string, unknown>) => {
      const checked = checkFields(raw);
      if ("error" in checked) throw new HttpError(400, checked.error);
      return checked.fields;
    };
    router.get("", ({ res }) => sendJson(res, readFavorites()));
    router.post("", async ({ res, body }) => {
      const fields = fieldsOf(await body());
      const data = await write((text) => {
        const next = addFavorite(text, fields, today());
        if (next === null) throw new HttpError(409, DUPLICATE);
        return next;
      });
      sendJson(res, data);
    });
    router.post("/update", async ({ res, body }) => {
      const raw = await body();
      const fields = fieldsOf(raw);
      const data = await write((text) => {
        const next = updateFavorite(text ?? "", String(raw.id), fields);
        if (next === "missing") throw new HttpError(404, MISSING);
        if (next === "duplicate") throw new HttpError(409, DUPLICATE);
        return next;
      });
      sendJson(res, data);
    });
    router.post("/place", async ({ res, body }) => {
      const { id, target, after } = await body();
      const data = await write((text) => {
        const next = placeFavorite(text ?? "", String(id), String(target), after === true);
        if (next === null) throw new HttpError(404, MISSING);
        return next;
      });
      sendJson(res, data);
    });
    router.post("/remove", async ({ res, body }) => {
      const { id } = await body();
      const data = await write((text) => {
        const next = removeFavorite(text ?? "", String(id));
        if (next === null) throw new HttpError(404, MISSING);
        return next;
      });
      sendJson(res, data);
    });
  },
};
