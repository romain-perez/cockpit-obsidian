import assert from "node:assert/strict";
import { test } from "node:test";
import { widgetFrom } from "../server/widget.ts";
import type { ServersData } from "../shared/types.ts";
import type { Upcoming } from "../shared/upcoming.ts";

const event = (title: string, date: string, start = "", end = "", exam = false): Upcoming => ({
  key: title,
  title,
  date,
  start,
  end,
  exam,
  place: "",
  event: null,
  link: null,
});
const input = {
  today: "2026-11-18",
  time: "14:55",
  events: [
    event("Dentiste", "2026-11-18", "14:30", "15:30"),
    event("Repas", "2026-11-19", "19:00"),
    event("Test 3 · M295", "2026-11-20", "07:55", "", true),
    event("Congé", "2026-11-23"),
    event("Cinéma", "2026-11-28", "20:00"),
  ],
  tasks: [
    { title: "Refcard", when: "demain", severity: "urgent" as const },
    { title: "Séquence", when: "", severity: "info" as const },
  ],
  servers: null,
};
const servers: ServersData = {
  reachable: true,
  error: null,
  checkedAt: 1,
  stale: false,
  site: null,
  machines: [],
  backups: [],
  alerts: [],
};

test("bar widget: next events, the one going on is marked", () => {
  const { events } = widgetFrom(input);
  assert.deepEqual(
    events.map((e) => [e.title, e.day, e.now]),
    [
      ["Dentiste", "aujourd'hui", true],
      ["Repas", "demain", false],
      ["Test 3 · M295", "ven. 20", false],
      ["Congé", "lun. 23", false],
    ],
  );
  assert.equal(widgetFrom({ ...input, events: [event("Loin", "2027-01-15")] }).events[0].day, "ven. 15 janv.");
  // later today, or the whole day: not "now"
  assert.equal(widgetFrom({ ...input, time: "14:00" }).events[0].now, false);
  assert.equal(widgetFrom({ ...input, events: [event("Congé", "2026-11-18")] }).events[0].now, false);
});

test("bar widget: next exam within a week, even after the rows shown", () => {
  assert.deepEqual(widgetFrom(input).exam, { title: "Test 3 · M295", day: "ven. 20", inDays: 2 });
  assert.equal(widgetFrom({ ...input, today: "2026-11-10" }).exam, null);
  assert.equal(widgetFrom({ ...input, events: [] }).exam, null);
});

test("bar widget: tasks", () => {
  const { tasks } = widgetFrom(input);
  assert.equal(tasks.total, 2);
  assert.deepEqual(tasks.first[0], { title: "Refcard", when: "demain", urgent: true });
});

test("bar widget: state of the servers", () => {
  const state = (data: Partial<ServersData>) => widgetFrom({ ...input, servers: { ...servers, ...data } }).servers?.state;
  const alert = { key: "a", title: "Le Pi ne répond plus", start: 1, end: null, critical: true };
  assert.equal(widgetFrom(input).servers, null);
  assert.equal(state({}), "ok");
  assert.equal(state({ alerts: [{ ...alert, end: 2 }] }), "ok");
  assert.equal(state({ alerts: [{ ...alert, critical: false }] }), "warning");
  assert.equal(state({ alerts: [alert] }), "failure");
  assert.equal(state({ alerts: [alert], stale: true }), "unknown");
  assert.equal(state({ reachable: false }), "unknown");
});
