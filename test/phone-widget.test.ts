// Phone widgets: data sent by the server, and the Scriptable script run with a fake Scriptable.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { widgetEvents, widgetFinances, widgetJarvis, widgetSchool, widgetServers, widgetsModule } from "../server/modules/widgets/index.ts";
import type { JarvisState, SchoolData, ServersData } from "../shared/types.ts";
import { createTestVault } from "./helpers.ts";

const SCRIPT = readFileSync(new URL("../public/cockpit-widget.js", import.meta.url), "utf8");
const NOW = new Date(2031, 2, 10, 9, 30); // a Monday

interface Options {
  status?: number;
  offline?: boolean;
  files?: Map<string, string>;
  now?: Date;
  parameter?: string;
  tap?: "app" | "scriptable";
  tapped?: string;
}
/** Runs the script as a widget; returns the texts drawn, the files kept and the widget. */
async function draw(
  answer: unknown,
  { status = 200, offline = false, files = new Map(), now = NOW, parameter = "agenda simple", tap, tapped }: Options = {},
) {
  const texts: string[] = [];
  let shown: any = null;
  let opened = "";
  const calls: any[] = [];
  const stack = (): any => ({
    addText: (text: string) => (texts.push(text), {}),
    addStack: stack,
    addDate: (date: Date) => (
      texts.push(`clock from ${date.getHours()}:${date.getMinutes()}`),
      { applyTimerStyle() {}, leftAlignText() {} }
    ),
    layoutVertically() {},
    addSpacer() {},
    centerAlignContent() {},
    bottomAlignContent() {},
    setPadding() {},
  });
  class FakeDate extends Date {
    constructor(...args: any[]) {
      super(...((args.length ? args : [now.getTime()]) as []));
    }
    static now = () => now.getTime();
  }
  class Drawing {
    setFillColor() {}
    fillRect() {}
    addPath() {}
    fillPath() {}
    getImage() {
      return {};
    }
  }
  const nothing = class {};
  await runInNewContext(`(async () => {${SCRIPT}\n})()`, {
    Date: FakeDate,
    config: { runsInWidget: !tapped },
    URLScheme: { forRunningScript: () => "scriptable:///run/Cockpit" },
    WebView: class {
      async loadURL(url: string) {
        opened = url;
      }
      async present(full: boolean) {
        if (full) opened += " full screen";
      }
    },
    Safari: { open: (url: string) => (opened = url) },
    args: { widgetParameter: parameter, queryParameters: { page: tapped } },
    Script: { setWidget: (w: unknown) => (shown = w), complete() {} },
    Keychain: {
      contains: (name: string) => name === "cockpit-widget-key" || Boolean(tap),
      get: (name: string) => (name === "cockpit-widget-key" ? "key" : tap),
    },
    FileManager: {
      local: () => ({
        joinPath: (a: string, b: string) => `${a}/${b}`,
        libraryDirectory: () => "",
        fileExists: (p: string) => files.has(p),
        readString: (p: string) => files.get(p),
        writeString: (p: string, text: string) => files.set(p, text),
        remove: (p: string) => files.delete(p),
      }),
    },
    Request: class {
      response = { statusCode: status };
      url: string;
      constructor(url: string) {
        this.url = url;
        calls.push(this);
      }
      async loadString() {
        if (offline) throw new Error("offline");
        return JSON.stringify(Array.isArray(answer) ? { events: answer } : answer);
      }
    },
    ListWidget: function () {
      return stack();
    },
    DrawContext: Drawing,
    Path: class {
      move() {}
      addCurve() {}
      addLine() {}
      closeSubpath() {}
    },
    Font: nothing,
    Color: nothing,
    Size: nothing,
    Rect: nothing,
    Point: nothing,
  });
  return { texts, files, widget: shown, calls, opened };
}
const event = (date: string, start: string, title: string, until: string) => ({ date, start, title, until });
const EVENTS = [
  event("2031-03-10", "08:00", "Fini", "2031-03-10T09:00"),
  event("2031-03-10", "14:00", "Dentiste", "2031-03-10T15:00"),
  event("2031-03-11", "", "Congé", "2031-03-12T00:00"),
  event("2031-03-20", "07:55", "Un titre vraiment très long qui ne tient pas", "2031-03-20T09:00"),
];

test("phone widget: next event, the two after it, nothing that is over", async () => {
  const { texts, widget, calls } = await draw(EVENTS);
  assert.deepEqual(texts.slice(0, 5), ["Agenda", "aujourd'hui, 14 h", "10", "mars", "Dentiste"]);
  assert.equal(texts[5], "11 mars : Congé");
  assert.match(texts[6], /^20 mars : Un titre .*…$/);
  assert.equal(texts.length, 7);
  assert.equal(calls[0].headers.authorization, "Bearer key");
  assert.ok(widget.url.endsWith("/#agenda"));
  const { widget: other } = await draw(EVENTS, { tap: "scriptable" });
  assert.equal(other.url, "scriptable:///run/Cockpit?page=agenda");
  assert.equal(widget.refreshAfterDate.getTime() - NOW.getTime(), 15 * 60_000);
});

test("phone widget: keeps the last data without network, and says how old they are", async () => {
  const { files } = await draw(EVENTS);
  const later = await draw([], { offline: true, files, now: new Date(2031, 2, 10, 16, 0) });
  assert.deepEqual(later.texts.slice(0, 5), ["Agenda", "demain", "lu à 9 h 30", "11", "mars"]);
  assert.ok((await draw([], { offline: true })).texts.some((t) => /Tailscale/.test(t)));
  assert.ok((await draw([])).texts.includes("Rien de prévu"));
});

test("phone widget: once its access is removed, nothing stays on the phone", async () => {
  const { files } = await draw(EVENTS);
  assert.equal(files.size, 1);
  const refused = await draw([], { status: 401, files });
  assert.equal(files.size, 0);
  assert.ok(refused.texts.some((t) => /Accès à demander/.test(t)));
});

test("phone widget: events of the note, with the moment they are over", () => {
  const vault = createTestVault({});
  const rows = [
    "| 2031-03-10 | 08:00 | 09:00 | Rendez-vous | Fini | | | |",
    "| 2031-03-10 | 14:00 | | Rendez-vous | Dentiste | | | |",
    "| 2031-03-10 | 23:30 | | Rendez-vous | Tard | | | |",
    "| 2031-03-11 | | | Rendez-vous | Congé | | | |",
    "| 2031-03-12 | 10:00 | 2031-03-14 16:00 | Rendez-vous | Voyage | | | |",
  ];
  const head = ["| Date | Début | Fin | Type | Titre | Lieu | Module | Remarque |", "| --- | --- | --- | --- | --- | --- | --- | --- |"];
  vault.write(vault.config.vault.agendaFile, `# Agenda\n\n${[...head, ...rows].join("\n")}\n`);
  assert.deepEqual(widgetEvents("2031-03-10", "09:30"), [
    event("2031-03-10", "14:00", "Dentiste", "2031-03-10T15:00"),
    event("2031-03-10", "23:30", "Tard", "2031-03-11T00:00"),
    event("2031-03-11", "", "Congé", "2031-03-12T00:00"),
    event("2031-03-12", "10:00", "Voyage", "2031-03-14T16:00"),
  ]);
  vault.cleanup();
});

test("phone widget: with the time, the date, the next event and the one after it", async () => {
  for (const parameter of ["", " Agenda "]) {
    const { texts } = await draw(EVENTS, { parameter });
    const first = ["clock from 0:0", "lundi 10 mars", "10", "mars", "Dentiste", "aujourd'hui, 14 h", "puis 11 mars : Congé"];
    assert.deepEqual(texts, first);
  }
  const late = await draw(EVENTS, { parameter: "agenda", now: new Date(2031, 2, 10, 23, 55) });
  assert.equal(late.widget.refreshAfterDate.getTime(), new Date(2031, 2, 11).getTime()); // the date changes at midnight
});

test("phone widget: every tile of the home page, whatever the case and the accents of its name", async () => {
  const show = async (parameter: string, data: unknown) => (await draw(data, { parameter })).texts;
  const machines = [
    { name: "Pi", value: "41 °C", percent: 48 },
    { name: "Mac", value: "ne répond plus", percent: null },
  ];
  assert.deepEqual(await show("serveurs", { title: "Le Mac ne répond plus", detail: "", machines }), [
    ...["Serveurs", "Le Mac ne répond plus", "", "Pi", "41 °C", "Mac", "ne répond plus"],
  ]);
  const course = (label: string, date: string, start: string, end: string) => ({
    ...{ label, title: "Conteneurs", room: "B12", date, start, until: `${date}T${end}` },
  });
  const courses = [
    course("M000", "2031-03-10", "07:55", "09:20"),
    course("M347", "2031-03-10", "09:40", "12:00"),
    course("Maths", "2031-03-11", "07:55", "09:20"),
  ];
  const off = { grade: 5.1, back: { code: "M347", date: "2031-05-12" }, exam: { title: "Test 1 · M165", date: "2031-03-20" } };
  assert.deepEqual(await show("ECOLE", { ...off, courses }), [
    ...["École", "aujourd'hui, 9 h 40", "M347", "B12, Conteneurs", "demain, 7 h 55 : Maths"],
  ]);
  assert.deepEqual(await show("École", { ...off, courses: [] }), [
    ...["École", "pas de cours", "5,1", "note CFC provisoire", "Test 1 · M165, jeu. 20 mars", "M347 reprend lun. 12 mai"],
  ]);
  assert.deepEqual(await show("a faire", { total: 5, tasks: [{ title: "Réviser", when: "demain" }] }), [
    ...["À faire", "5 en tout", "Réviser", "demain"],
  ]);
  assert.deepEqual(await show("projets", { total: 0, projects: [] }), ["Projets", "Aucun projet actif"]);
  const month = { problem: null, end: "2031-03-24", living: "300.00", next: { label: "Impôt", amount: "120.00" }, paid: 1, toPay: 4 };
  assert.deepEqual(await show("finances", month), [
    ...["Finances", "jusqu'au 24 mars", "300.00", "CHF pour vivre", "Impôt", "1 sur 4 payés", "120.00 CHF"],
  ]);
  assert.deepEqual(await show("favoris", { favorites: [{ name: "Moodle", url: "https://moodle.example" }] }), ["Favoris", "Moodle"]);
  assert.deepEqual(await show("Jarvis", { text: "C'est noté.", askedAt: new Date(2031, 2, 9, 9, 52).toISOString() }), [
    ...["Jarvis", "9 mars, 9 h 52", "C'est noté.", "Demander à Jarvis"],
  ]);
  assert.match((await show("finance", month)).join(" "), /Nom inconnu .*finance/);
});

test("phone widget: what the server keeps of each page", () => {
  const vault = createTestVault({ finances: { planFile: "Plan.md" } });
  assert.match(widgetFinances("2031-01-26").problem!, /introuvable/);
  vault.write(
    "Plan.md",
    [
      ...["## Janvier 2031", "", "### Janvier 2031 · 25.01 → 24.02.2031", "", "| Poste | CHF |", "| --- | ---: |"],
      ...[
        "| ➕ Salaire | 1'000.00 |",
        "| ➖ Vie courante | −300.00 |",
        "",
        "- [x] Loyer : 100.00",
        "- [ ] Impôt (acompte) : 120.00 (30.01)",
        "",
      ],
    ].join("\n"),
  );
  const finances = widgetFinances("2031-01-26");
  assert.deepEqual(finances, {
    problem: null,
    end: "2031-02-24",
    living: "300.00",
    next: { label: "Impôt", amount: "120.00" },
    paid: 1,
    toPay: 2,
  });
  vault.cleanup();

  const machine = (name: string, online: boolean) => ({ name, online, gauges: [{ value: "41 °C", percent: 48 }] });
  const servers = { reachable: true, stale: false, site: null, alerts: [], machines: [machine("Pi", true), machine("Mac", false)] };
  assert.deepEqual(widgetServers(servers as unknown as ServersData).machines, [
    { name: "Pi", value: "41 °C", percent: 48 },
    { name: "Mac", value: "ne répond plus", percent: null },
  ]);
  const jarvis = { reachable: true, busy: false, pending: null, exchanges: [{ answer: "**Oui**, Monsieur.", askedAt: null }] };
  assert.equal(widgetJarvis(jarvis as unknown as JarvisState).text, "Oui, Monsieur.");
  assert.equal(widgetJarvis({ ...jarvis, pending: {} } as unknown as JarvisState).text, "Il attend ton accord");

  const school = {
    today: "2031-03-10",
    week: [{ date: "2031-03-10", courses: [{ code: "M347", label: "M347", start: "07:55", end: "09:20", room: "B12" }], exams: [] }],
    modules: [{ code: "M165", title: "NoSQL", nextCourse: null, exams: [{ name: "Test 1", date: "2031-03-20", done: false }] }],
    cfc: null,
  } as unknown as SchoolData;
  assert.equal(widgetSchool(school, "09:00").courses.length, 1);
  assert.equal(widgetSchool(school, "09:20").courses.length, 0); // over
  assert.deepEqual(widgetSchool(school, "09:20").exam, { title: "Test 1 · M165", date: "2031-03-20" });
});

test("phone widget: a tap tells the page to the Cockpit, then opens the app through the shortcut", async () => {
  const { calls, opened } = await draw({ ok: true }, { tapped: "finances", tap: "app" });
  assert.ok(calls[0].url.endsWith("/api/widgets/open"));
  assert.deepEqual(JSON.parse(calls[0].body), { page: "finances" });
  assert.equal(opened, "shortcuts://run-shortcut?name=Ouvrir%20Cockpit");
  const inside = await draw({}, { tapped: "finances", tap: "scriptable" });
  assert.ok(inside.opened.endsWith("/#finances full screen"));
  assert.equal(inside.calls.length, 0);
  assert.ok((await draw({}, { tapped: "finances", tap: "app", offline: true })).opened); // the app opens anyway

  const routes = new Map<string, (request: any) => unknown>();
  widgetsModule.registerRoutes({ get() {}, post: (path, handler) => routes.set(path, handler) });
  const send = async (path: string, body = {}) => {
    let text = "";
    const res = { writeHead() {}, setHeader() {}, end: (answer: unknown) => (text = String(answer)) };
    await routes.get(path)!({ res, body: async () => body });
    return JSON.parse(text);
  };
  assert.deepEqual(await send("/opened"), { page: null });
  await send("/open", { page: "finances" });
  assert.deepEqual(await send("/opened"), { page: "finances" });
  assert.deepEqual(await send("/opened"), { page: null }); // once
  await assert.rejects(send("/open", { page: "https://example.com" }), /Page inconnue/);
});
