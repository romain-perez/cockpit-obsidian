// Phone widgets: data sent by the server, and the Scriptable script run with a fake Scriptable.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { widgetEvents } from "../server/modules/widgets/index.ts";
import { createTestVault } from "./helpers.ts";

const SCRIPT = readFileSync(new URL("../public/cockpit-widget.js", import.meta.url), "utf8");
const NOW = new Date(2031, 2, 10, 9, 30); // a Monday

interface Options {
  status?: number;
  offline?: boolean;
  files?: Map<string, string>;
  now?: Date;
  parameter?: string;
}
/** Runs the script as a widget; returns the texts drawn, the files kept and the widget. */
async function draw(
  events: unknown[],
  { status = 200, offline = false, files = new Map(), now = NOW, parameter = "agenda simple" }: Options = {},
) {
  const texts: string[] = [];
  let shown: any = null;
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
    config: { runsInWidget: true },
    args: { widgetParameter: parameter },
    Script: { setWidget: (w: unknown) => (shown = w), complete() {} },
    Keychain: { contains: () => true, get: () => "key" },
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
        return JSON.stringify({ events });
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
  return { texts, files, widget: shown, calls };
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
  for (const parameter of ["", " Agenda ", "inconnu"]) {
    const { texts } = await draw(EVENTS, { parameter });
    const first = ["clock from 0:0", "lundi 10 mars", "10", "mars", "Dentiste", "aujourd'hui, 14 h", "puis 11 mars : Congé"];
    assert.deepEqual(texts, first);
  }
  const late = await draw(EVENTS, { parameter: "agenda", now: new Date(2031, 2, 10, 23, 55) });
  assert.equal(late.widget.refreshAfterDate.getTime(), new Date(2031, 2, 11).getTime()); // the date changes at midnight
});
