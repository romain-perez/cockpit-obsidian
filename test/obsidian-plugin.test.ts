import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clockLabel,
  courseTitle,
  dayLabel,
  examShort,
  gradePosition,
  longDate,
  notePathFromLink,
  remainingLabel,
  resolveExternalLink,
  ringArc,
  schoolDays,
  visibleTasks,
} from "../extras/obsidian-plugin/src/logic.ts";
import { HOLOGRAM_COLORS, recolor, scopeCss, scopeSelector } from "../extras/obsidian-plugin/scope-css.ts";
import type { SchoolDay, Task } from "../shared/types.ts";

test("plugin: obsidian:// links of this vault become note paths, others stay outside", () => {
  const link = "obsidian://open?vault=vault&file=%C3%89cole%2F2%C3%A8me%20ann%C3%A9e%2FM295%20Back-End%2FS%C3%A9quence%206";
  assert.equal(notePathFromLink(link, "vault"), "École/2ème année/M295 Back-End/Séquence 6");
  assert.equal(notePathFromLink(link, "other-vault"), null);
  assert.equal(notePathFromLink("obsidian://open?vault=vault", "vault"), null);
  assert.equal(notePathFromLink("https://drive.google.com/x", "vault"), null);
  assert.equal(notePathFromLink("http://127.0.0.1:4321", "vault"), null);
});

test("plugin: remaining time and progress ring", () => {
  assert.equal(remainingLabel(168), "2:48");
  assert.equal(remainingLabel(5), "0:05");
  assert.equal(remainingLabel(-3), "0:00");
  const full = 2 * Math.PI * 48;
  assert.deepEqual(ringArc(0, 48), { length: full, offset: full });
  assert.equal(ringArc(0.25, 48).offset, full * 0.75);
  assert.equal(ringArc(1.5, 48).offset, 0);
});

test("plugin: school days skip the weekend, labels in French", () => {
  const day = (date: string): SchoolDay => ({ date, courses: [], exams: [] });
  const week = ["2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"].map(day);
  assert.deepEqual(
    schoolDays(week).map((d) => d.date),
    ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"],
  );
  assert.equal(dayLabel("2026-12-01"), "MAR 01");
  assert.equal(longDate(new Date(2026, 10, 30, 9, 12)), "lundi 30 novembre");
  assert.equal(clockLabel(new Date(2026, 10, 30, 9, 2)), "09:02");
  assert.equal(examShort("TDC · M347"), "TDC");
});

test("plugin: course titles, CFC scale and tasks order", () => {
  const modules = [{ code: "M426", title: "Développer un logiciel avec des méthodes agiles" }];
  assert.equal(courseTitle({ code: "M426", label: "M426" }, modules), "Développer un logiciel avec des méthodes agiles");
  assert.equal(courseTitle({ code: "ANGL", label: "Anglais" }, modules), "Anglais");
  assert.ok(Math.abs(gradePosition(5.1) - 55) < 1e-9);
  assert.equal(gradePosition(3), 0);
  assert.equal(gradePosition(6.5), 100);
  const task = (id: string, severity: Task["severity"]): Task => ({
    id,
    title: id,
    detail: "",
    when: "",
    severity,
    color: "",
    fingerprint: id,
  });
  const { shown, more } = visibleTasks([task("a", "info"), task("b", "urgent"), task("c", "warning"), task("d", "urgent")], 3);
  assert.deepEqual(
    shown.map((t) => t.id),
    ["b", "d", "c"],
  );
  assert.equal(more, 1);
});

test("plugin: the web stylesheet is scoped to the Cockpit tab", () => {
  const css = `/* comment */
:root { --a: 1; }
html, body, #root { height: 100%; }
body.dark .x { color: red; }
* { box-sizing: border-box; }
.card, .panel > a:not(.b, .c) { width: min(940px, 74vw); height: 50vh; }
@keyframes spin { to { transform: rotate(1turn); } }
@media (max-width: 760px) { .card { width: 100%; } }
@media (prefers-reduced-motion: reduce) { .card { animation: none; } }`;
  const out = scopeCss(css, ".app");
  assert.match(out, /^\.app \{ --a: 1; \}/m);
  assert.match(out, /^\.app,\n\.app,\n\.app \{ height: 100%; \}/m);
  assert.match(out, /^\.app\.dark \.x \{/m);
  assert.match(out, /^\.app \* \{ box-sizing/m);
  assert.match(out, /^\.app \.card,\n\.app \.panel > a:not\(\.b, \.c\) \{ width: min\(940px, 74cqw\); height: 50cqh; \}/m);
  assert.match(out, /@keyframes spin \{ to \{ transform: rotate\(1turn\); \} \}/);
  assert.match(out, /@container \(max-width: 760px\) \{\n\.app \.card \{ width: 100%; \}\n\}/);
  assert.match(out, /@media \(prefers-reduced-motion: reduce\) \{\n\.app \.card \{/);
  assert.ok(!out.includes("comment"));
  assert.equal(scopeSelector(":root-x", ".app"), ".app :root-x");
  assert.equal(recolor("a: rgba(242, 181, 140, 0.5); b: #F2B58C;", HOLOGRAM_COLORS), "a: rgba(95, 212, 255, 0.5); b: #5fd4ff;");
});

test("plugin: links other than notes open outside Obsidian", () => {
  assert.equal(resolveExternalLink("https://drive.google.com/x", "http://127.0.0.1:4321"), "https://drive.google.com/x");
  assert.equal(resolveExternalLink("/api/google/connect", "http://127.0.0.1:4321"), "http://127.0.0.1:4321/api/google/connect");
  assert.equal(resolveExternalLink("#school", "http://127.0.0.1:4321"), null);
});
