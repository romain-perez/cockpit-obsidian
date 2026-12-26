// Pure logic of the v2 interface: quick add of an event, arrangement of the tiles, files of the interface.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { resolveStaticFile } from "../server/core/static.ts";
import { readLayout, saveLayout } from "../server/modules/home/store.ts";
import { changeTile, completeLayout, moveTile, parseLayout, placeTile, type HomeLayout } from "../shared/home-layout.ts";
import { parseQuickAdd } from "../shared/quick-add.ts";
import type { AgendaEvent, CalendarDay } from "../shared/types.ts";
import { monthDays, upcomingEvents } from "../src/agenda/upcoming.ts";
import { isEmbedded } from "../src/embedded.ts";
import { parseRoute } from "../src/routes.ts";
import { goesThrough, intentOf, neighbourOf, pagePosition, stretchAt } from "../src/swipe.ts";
import { createTestVault } from "./helpers.ts";

const FRIDAY = "2026-12-25";
const parse = (text: string) => {
  const e = parseQuickAdd(text, FRIDAY);
  return e && [e.title, e.date, e.start, e.end, e.place, e.type, e.module];
};

test("quick add: day, time and place in everyday French", () => {
  const appointment = (title: string, date: string, start = "", end = "", place = "") => [
    title,
    date,
    start,
    end,
    place,
    "appointment",
    "",
  ];
  const cases: [string, unknown][] = [
    ["dentiste mardi à 14h", appointment("Dentiste", "2026-12-29", "14:00")],
    ["Dentiste mardi à 14 h 30 à Bulle", appointment("Dentiste", "2026-12-29", "14:30", "", "Bulle")],
    ["demain 8:15 garage", appointment("Garage", "2026-12-26", "08:15")],
    ["après-demain souper chez Camille", appointment("Souper", "2026-12-27", "", "", "Chez Camille")],
    ["aujourd’hui à midi repas", appointment("Repas", "2026-12-25", "12:00")],
    ["réunion lundi de 9h à 10h30", appointment("Réunion", "2026-12-28", "09:00", "10:30")],
    ["vendredi cinéma", appointment("Cinéma", "2027-01-01")], // never today
    ["coiffeur le 29 à 10h", appointment("Coiffeur", "2026-12-29", "10:00")],
    ["coiffeur le 3", appointment("Coiffeur", "2027-01-03")],
    ["vacances 8 mars", appointment("Vacances", "2027-03-08")],
    ["Visite mercredi 6 janvier 2027 à 16h", appointment("Visite", "2027-01-06", "16:00")],
    ["contrôle 12.02 à 11h", appointment("Contrôle", "2027-02-12", "11:00")],
    ["contrôle 12.02.28", appointment("Contrôle", "2028-02-12")],
    ["bilan dans 2 semaines", appointment("Bilan", "2027-01-08")],
  ];
  for (const [text, expected] of cases) assert.deepEqual(parse(text), expected, text);
});

test("quick add: exams and their module", () => {
  assert.deepEqual(parse("examen M347 jeudi à 7h55"), ["Examen", "2026-12-31", "07:55", "", "", "exam", "M347"]);
  assert.deepEqual(parse("test 2 M295 le 8 janvier"), ["Test 2", "2027-01-08", "", "", "", "exam", "M295"]);
  assert.deepEqual(parse("devoirs M295 demain"), ["Devoirs M295", "2026-12-26", "", "", "", "appointment", ""]);
});

test("quick add: refuses what it can't place instead of guessing", () => {
  for (const text of [
    "",
    "dentiste",
    "dentiste à 14h",
    "mardi à 14h",
    "fête 31 février",
    "réunion mardi 25h",
    "réunion mardi de 15h à 14h",
  ])
    assert.equal(parse(text), null, text);
});

const layout: HomeLayout = [
  { id: "tasks", size: "wide", hidden: false },
  { id: "school", size: "small", hidden: true },
  { id: "projects", size: "small", hidden: false },
];
const ids = (l: HomeLayout) => l.map((t) => t.id).join(" ");

test("tiles: move, place, hide, resize", () => {
  assert.equal(ids(moveTile(layout, "projects", -1)), "projects tasks school"); // skips the hidden tile
  assert.equal(moveTile(layout, "tasks", -1), layout);
  assert.equal(moveTile(layout, "nope", 1), layout);
  assert.equal(ids(placeTile(layout, "tasks", "projects", true)), "school projects tasks");
  assert.equal(placeTile(layout, "tasks", "tasks", true), layout);
  assert.deepEqual(changeTile(layout, "school", { hidden: false, size: "wide" })[1], { id: "school", size: "wide", hidden: false });
});

test("tiles: a saved arrangement survives tiles that appear or disappear", () => {
  const defaults: HomeLayout = [layout[2], { id: "servers", size: "small", hidden: false }, layout[0]];
  assert.equal(ids(completeLayout(layout, defaults)), "tasks projects servers");
  assert.equal(completeLayout(null, defaults), defaults);
  for (const bad of [
    null,
    {},
    [1],
    [{ id: "A", size: "wide", hidden: false }],
    [{ id: "a", size: "huge", hidden: false }],
    [layout[0], layout[0]],
  ])
    assert.equal(parseLayout(bad), null);
});

test("tiles: one arrangement per screen, stored outside the vault", async () => {
  const vault = createTestVault({ server: { stateFolder: mkdtempSync(join(tmpdir(), "cockpit-state-")) } });
  assert.equal(readLayout("phone"), null);
  assert.equal(await saveLayout("phone", layout), true);
  assert.deepEqual(readLayout("phone"), layout);
  assert.equal(readLayout("desktop"), null);
  assert.equal(await saveLayout("watch", layout), false);
  assert.equal(await saveLayout("phone", "x"), false);
  assert.deepEqual(readLayout("phone"), layout);
  assert.equal(await saveLayout("phone", null), true);
  assert.equal(readLayout("phone"), null);
  rmSync(vault.config.server.stateFolder, { recursive: true });
  vault.cleanup();
});

test("interface files: pages of a folder, main page by default, nothing outside", () => {
  const root = mkdtempSync(join(tmpdir(), "cockpit-static-"));
  const dist = join(root, "dist");
  mkdirSync(join(dist, "help"), { recursive: true });
  writeFileSync(join(root, "secret.txt"), "secret");
  for (const file of ["index.html", "help/index.html", "app.js"]) writeFileSync(join(dist, file), file);
  const resolved = (path: string) =>
    resolveStaticFile(dist, path)
      .slice(dist.length + 1)
      .replaceAll("\\", "/");
  assert.equal(resolved("/"), "index.html");
  assert.equal(resolved("/app.js"), "app.js");
  assert.equal(resolved("/help"), "help/index.html");
  assert.equal(resolved("/help/"), "help/index.html");
  for (const path of ["/nope", "/../secret.txt", "/%2e%2e/secret.txt", "/%2e%2e%2fsecret.txt", "/%", "/app.js%00"])
    assert.equal(resolved(path), "index.html", path);
  rmSync(root, { recursive: true });
});

const event = (fields: Partial<AgendaEvent>): AgendaEvent => ({
  id: fields.title ?? "x",
  date: FRIDAY,
  start: "",
  end: "",
  endDate: "",
  type: "appointment",
  title: "x",
  place: "",
  module: "",
  note: "",
  color: "",
  ...fields,
});
const day = (date: string, events: AgendaEvent[]): CalendarDay => ({ date, courses: [], exams: [], events });

test("next events: what is over disappears, an event over several days appears once", () => {
  const trip = event({ title: "Zurich", date: "2026-12-24", start: "18:00", endDate: "2026-12-26", end: "12:00" });
  const days = [
    day("2026-12-24", [trip]),
    day(FRIDAY, [
      trip,
      event({ title: "Midi", start: "12:00" }),
      event({ title: "Férié" }),
      event({ title: "Souper", start: "19:00", end: "22:00" }),
    ]),
    day("2026-12-26", [trip, event({ title: "Marché", date: "2026-12-26", start: "08:00" })]),
  ];
  const titles = (now: string, today = FRIDAY) => upcomingEvents(days, today, now).map((e) => e.title);
  assert.deepEqual(titles("11:00"), ["Zurich", "Férié", "Midi", "Souper", "Marché"]);
  assert.deepEqual(titles("12:59"), ["Zurich", "Férié", "Midi", "Souper", "Marché"]); // an hour when there is no end
  assert.deepEqual(titles("13:00"), ["Zurich", "Férié", "Souper", "Marché"]);
  assert.deepEqual(titles("23:59"), ["Zurich", "Férié", "Marché"]);
  assert.deepEqual(titles("12:00", "2026-12-26"), []); // last day of the trip, after its end
});

test("month grid: whole weeks from Monday, only those of the month", () => {
  const span = (year: number, month: number) => {
    const days = monthDays(year, month);
    return [days.length, days[0].getDay(), days[0].getDate(), days.at(-1)!.getDate()];
  };
  assert.deepEqual(span(2026, 11), [35, 1, 30, 3]);
  assert.deepEqual(span(2027, 1), [28, 1, 1, 28]); // February 2027 is exactly four weeks
  assert.deepEqual(span(2026, 7), [42, 1, 27, 6]);
});

test("addresses: pages, tabs, days, and those of the former interface", () => {
  const route = (hash: string) => {
    const { page, tab, date, add } = parseRoute(hash);
    return [page, tab, date, add];
  };
  assert.deepEqual(route(""), ["home", null, null, false]);
  assert.deepEqual(route("#agenda/2026-12-27/add"), ["agenda", "2026-12-27", "2026-12-27", true]);
  assert.deepEqual(route("#school/grades"), ["school", "grades", null, false]);
  assert.deepEqual(route("#nope"), ["home", null, null, false]);
  const former = {
    "#today/calendar": "agenda",
    "#school/stats": "school grades",
    "#projects/list": "projects",
    "#personal": "notes folders",
  };
  for (const [hash, expected] of Object.entries(former)) assert.equal(route(hash).slice(0, 2).filter(Boolean).join(" "), expected, hash);
});

test("embedded: only inside another app, not in a browser nor from the home screen", () => {
  const webView = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  assert.equal(isEmbedded(webView, false), true);
  assert.equal(isEmbedded(webView, true), false); // same name, but opened by its icon
  assert.equal(isEmbedded(`${webView} FxiOS/145.0 Safari/605.1.15`, false), false);
  assert.equal(
    isEmbedded("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36", false),
    false,
  );
});

test("swipe: the page beside, a clear direction, and when it stays", () => {
  assert.equal(neighbourOf("home", -5), "apps");
  assert.equal(neighbourOf("home", 5), null);
  assert.equal(neighbourOf("jarvis", 5), "apps");
  assert.equal(neighbourOf("organize", -5), null);
  assert.equal(neighbourOf("finances", 5), "home"); // an app stands where "Applis" is
  assert.equal(neighbourOf("finances", -5), "jarvis");

  assert.equal(intentOf(6, 2), null);
  assert.equal(intentOf(-20, 5), "swipe");
  assert.equal(intentOf(20, 18), "scroll"); // diagonal: the page scrolls

  assert.equal(pagePosition(-100, 400, false), -100);
  assert.equal(pagePosition(-900, 400, false), -400);
  assert.ok(pagePosition(100, 400, true) < 30); // nothing there: it resists

  assert.equal(goesThrough(-100, 400, 0), false);
  assert.equal(goesThrough(-160, 400, 0), true);
  assert.equal(goesThrough(-60, 400, -0.8), true); // flick
  assert.equal(goesThrough(-300, 400, 0.8), false); // flick back

  assert.equal(stretchAt(1), 1);
  assert.ok(stretchAt(1.5) > 1.2);
});
