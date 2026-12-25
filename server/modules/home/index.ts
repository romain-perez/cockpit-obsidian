// Home module (v2 interface): the arrangement of the tiles, kept on the server so that it follows the user.
//   GET  /api/home/layout?screen=phone|desktop   { tiles: [{ id, size, hidden }] | null }  null: default arrangement
//   POST /api/home/layout                        { screen, tiles }                         tiles null: back to the default
import { HttpError, sendJson, sendText } from "../../core/http.ts";
import type { CockpitModule } from "../../core/module.ts";
import { isScreen } from "../../../shared/home-layout.ts";
import { readLayout, saveLayout } from "./store.ts";

export const homeModule: CockpitModule = {
  manifest: {
    id: "home",
    name: "Accueil",
    version: "1.0.0",
    icon: "home",
    description: "Disposition des tuiles de l'accueil.",
  },
  registerRoutes(router) {
    router.get("/layout", ({ url, res }) => {
      const screen = url.searchParams.get("screen");
      if (!isScreen(screen)) throw new HttpError(400, "screen : phone ou desktop attendu");
      sendJson(res, { tiles: readLayout(screen) });
    });
    router.post("/layout", async ({ res, body }) => {
      const { screen, tiles } = await body();
      if (!(await saveLayout(screen, tiles))) throw new HttpError(400, "Disposition invalide.");
      sendText(res, 204);
    });
  },
};
