// Favorites: addresses accepted, text of the note, routes, search.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { HttpError, sendText } from "../server/core/http.ts";
import { ModuleRegistry } from "../server/core/registry.ts";
import { favoritesModule } from "../server/modules/favorites/index.ts";
import {
  addFavorite,
  checkFields,
  favoriteId,
  parseFavorites,
  placeFavorite,
  removeFavorite,
  updateFavorite,
} from "../server/modules/favorites/note.ts";
import { hostOf, looksLikeUrl, nameFromUrl, normalizeUrl, type Favorite } from "../shared/favorites.ts";
import type { FavoritesData } from "../shared/types.ts";
import { homeFavorites } from "../shared/favorites.ts";
import { byGroup, initialOf, matchFavorites, toneOf } from "../src/v2/favorites/favorites.ts";
import { createTestVault } from "./helpers.ts";

test("favorites: addresses, only those of the web", () => {
  const cases: Record<string, string | null> = {
    "github.com": "https://github.com/",
    " https://Example.org/a?b=1#c ": "https://example.org/a?b=1#c",
    "localhost:3000/x": "http://localhost:3000/x",
    "192.168.1.2:8090": "http://192.168.1.2:8090/",
    "nas.local": "http://nas.local/",
    "https://fr.wikipedia.org/wiki/Java_(langage)": "https://fr.wikipedia.org/wiki/Java_%28langage%29",
    "javascript:alert(1)": null,
    "JavaScript://x%0aalert(1)": null,
    "file:///etc/passwd": null,
    "data:text/html,x": null,
    "mailto:a@example.org": null,
    "https://user:secret@example.org": null,
    "deux mots": null,
    "": null,
  };
  for (const [typed, expected] of Object.entries(cases)) assert.equal(normalizeUrl(typed), expected, typed);
  assert.deepEqual(["github.com", "https://localhost:3000", "docs", "deux mots.fr", "3.14", "node.js"].map(looksLikeUrl), [
    true,
    true,
    false,
    false,
    true,
    true,
  ]);
  assert.deepEqual(["https://www.github.com/x", "http://192.0.2.1:80/", "https://docs.docker.com"].map(nameFromUrl), [
    "Github",
    "192.0.2.1",
    "Docker",
  ]);
  assert.equal(hostOf("https://www.example.org:8443/a"), "example.org:8443");
});

const fields = (url: string, name: string, group = "Code", pinned = false) => ({ url: normalizeUrl(url)!, name, group, pinned });
const id = (url: string) => favoriteId(normalizeUrl(url)!);
const NOTE = `---
tags: [favoris]
---
# Favoris

Mon introduction.

## École

- [Moodle](https://moodle.example.org/) ⭐
- [Horaire](https://horaire.example.org/) (code 1234)

Un commentaire à garder.

## Code

* [Forge](https://forge.example.org/)
- pas un lien
- [Piège](javascript:alert(1))

\`\`\`
- [Exemple](https://dans-un-bloc.example.org/)
\`\`\`
`;

test("favorites: the note is read as a person would", () => {
  assert.deepEqual(
    parseFavorites(NOTE).map((f) => [f.group, f.name, f.pinned]),
    [
      ["École", "Moodle", true],
      ["École", "Horaire", false],
      ["Code", "Forge", false],
    ],
  );
  assert.equal(parseFavorites("- [A](https://a.example.org)\n- [B](https://a.example.org/)").length, 1);
  assert.equal(parseFavorites("- [A](https://a.example.org)")[0].group, "Divers");
});

test("favorites: every change keeps the rest of the note", () => {
  const added = addFavorite(NOTE, fields("docs.example.org", "Docs"), "2026-12-26")!;
  assert.equal(
    added,
    NOTE.replace("* [Forge](https://forge.example.org/)\n", "* [Forge](https://forge.example.org/)\n- [Docs](https://docs.example.org/)\n"),
  );
  assert.equal(addFavorite(NOTE, fields("https://moodle.example.org", "Encore"), "2026-12-26"), null); // same address
  assert.ok(
    addFavorite(NOTE, fields("a.example.org", "A", "Maison", true), "2026-12-26")!.endsWith(
      "```\n\n## Maison\n\n- [A](https://a.example.org/) ⭐\n",
    ),
  );

  const renamed = updateFavorite(NOTE, id("horaire.example.org"), fields("horaire.example.org", "Mon horaire", "École", true));
  assert.equal(
    renamed,
    NOTE.replace("[Horaire](https://horaire.example.org/) (code 1234)", "[Mon horaire](https://horaire.example.org/) (code 1234) ⭐"),
  );
  assert.equal(updateFavorite(NOTE, "nope", fields("x.org", "X")), "missing");
  assert.equal(updateFavorite(NOTE, id("horaire.example.org"), fields("moodle.example.org", "X")), "duplicate");

  assert.equal(removeFavorite(NOTE, id("moodle.example.org")), NOTE.replace("- [Moodle](https://moodle.example.org/) ⭐\n", ""));
  assert.equal(removeFavorite(NOTE, "nope"), null);
  // The last one of a group takes the empty heading with it
  const two = "# F\n\n## A\n\n- [a](https://a.org/)\n\n## B\n\n- [b](https://b.org/)\n";
  assert.equal(removeFavorite(two, id("a.org")), "# F\n\n## B\n\n- [b](https://b.org/)\n");
  assert.equal(removeFavorite(two, id("b.org")), "# F\n\n## A\n\n- [a](https://a.org/)\n");
  assert.equal(
    updateFavorite(two, id("a.org"), fields("a.org", "a", "B")),
    "# F\n\n## B\n\n- [b](https://b.org/)\n- [a](https://a.org/)\n",
  );
});

test("favorites: order, within a group and to another one", () => {
  const names = (text: string | null) =>
    parseFavorites(text!)
      .map((f) => `${f.group[0]}:${f.name}`)
      .join(" ");
  const place = (a: string, b: string, after: boolean) => names(placeFavorite(NOTE, id(a), id(b), after));
  assert.equal(place("horaire.example.org", "moodle.example.org", false), "É:Horaire É:Moodle C:Forge");
  assert.equal(place("moodle.example.org", "horaire.example.org", true), "É:Horaire É:Moodle C:Forge");
  assert.equal(place("moodle.example.org", "forge.example.org", false), "É:Horaire C:Moodle C:Forge");
  assert.equal(place("forge.example.org", "moodle.example.org", true), "É:Moodle É:Forge É:Horaire");
  assert.equal(placeFavorite(NOTE, id("moodle.example.org"), id("moodle.example.org"), true), null);
});

test("favorites: what is typed can't break the note", () => {
  const checked = checkFields({ url: "a.org", name: " [Un]\n ## nom ⭐", group: "## Mon\ngroupe", pinned: "oui" });
  assert.deepEqual(checked, { fields: { url: "https://a.org/", name: "(Un) ## nom", group: "Mon groupe", pinned: false } });
  assert.ok("error" in checkFields({ url: "javascript:alert(1)", name: "x" }));
  assert.ok("error" in checkFields({ url: "a.org", name: "⭐" }));
  assert.deepEqual("fields" in checked && parseFavorites(addFavorite(null, checked.fields, "2026-12-26")!).map((f) => f.name), [
    "(Un) ## nom",
  ]);
});

test("favorites: search, home page, colors", () => {
  const favorite = (name: string, group: string, url: string, pinned = false): Favorite => ({ id: url, name, group, url, pinned });
  const all = [
    favorite("Horaire", "École", "https://example.org/"),
    favorite("GitHub", "Code", "https://github.com/", true),
    favorite("Mon école", "Maison", "https://git.example.org/"),
  ];
  const names = (query: string) => matchFavorites(all, query).map((f) => f.name);
  assert.deepEqual(names("ecole"), ["Horaire", "Mon école"]);
  assert.deepEqual(names("git"), ["GitHub", "Mon école"]);
  assert.deepEqual(names("https://github.com"), ["GitHub"]);
  assert.deepEqual(names("rien du tout"), []);
  assert.equal(names(" ").length, 3);
  assert.deepEqual(
    homeFavorites(all).map((f) => f.name),
    ["GitHub"],
  );
  assert.equal(homeFavorites(all.map((f) => ({ ...f, pinned: false }))).length, 3);
  assert.deepEqual(
    byGroup(all).map((g) => g.name),
    ["École", "Code", "Maison"],
  );
  assert.equal(toneOf("https://www.github.com/a"), toneOf("https://github.com/b"));
  assert.deepEqual(["école", "« x »", "…"].map(initialOf), ["É", "X", "•"]);
});

test("favorites: routes, from no note at all", async () => {
  const vault = createTestVault({ vault: { favoritesFile: "Perso/Favoris.md" } });
  const file = join(vault.config.vault.path, "Perso/Favoris.md");
  const registry = new ModuleRegistry([favoritesModule]);
  const server = createServer(async (req, res) => {
    try {
      if (!(await registry.handle(new URL(req.url ?? "/", "http://localhost"), req, res))) sendText(res, 404);
    } catch (e) {
      sendText(res, e instanceof HttpError ? e.status : 500, (e as Error).message);
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/favorites`;
  const send = async (route: string, body: unknown) => {
    const response = await fetch(base + route, {
      method: "POST",
      headers: { origin: "http://localhost:4321" },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, text, data: response.ok ? (JSON.parse(text) as FavoritesData) : null };
  };
  assert.deepEqual(await (await fetch(base)).json(), { favorites: [], link: null });
  assert.equal((await send("", { url: "javascript:alert(1)", name: "x" })).status, 400);
  assert.equal((await send("/remove", { id: "x" })).status, 404);
  assert.equal(existsSync(file), false); // nothing written for nothing

  const first = await send("", { url: "github.com", name: "GitHub", group: "Code", pinned: true });
  assert.deepEqual([first.status, first.data!.favorites.length], [200, 1]);
  assert.match(first.data!.link!, /^obsidian:.*Favoris$/);
  assert.match(readFileSync(file, "utf8"), /^---\ntags:\n {2}- favoris\ncreated: \d{4}-/);
  assert.deepEqual([(await send("", { url: "https://github.com", name: "Bis" })).status], [409]);
  // Changed by hand meanwhile: the change is kept
  writeFileSync(file, readFileSync(file, "utf8").replace("# Favoris", "# Mes sites"));
  const { id: github } = first.data!.favorites[0];
  const updated = await send("/update", { id: github, url: "github.com", name: "Forge", group: "Travail", pinned: false });
  assert.deepEqual(
    updated.data!.favorites.map((f) => [f.name, f.group, f.pinned]),
    [["Forge", "Travail", false]],
  );
  assert.match(readFileSync(file, "utf8"), /# Mes sites/);
  // Several at once: none is lost
  await Promise.all(["a.org", "b.org", "c.org"].map((url) => send("", { url, name: url, group: "Travail" })));
  const all = ((await (await fetch(base)).json()) as FavoritesData).favorites;
  assert.equal(all.length, 4);
  assert.equal((await send("/place", { id: all[3].id, target: all[0].id, after: false })).data!.favorites[0].id, all[3].id);
  assert.equal((await send("/remove", { id: github })).data!.favorites.length, 3);
  server.close();
  server.closeAllConnections();
  vault.cleanup();
});
