// Pure logic of the v2 pages: school, projects, journal entries written as callouts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseJournalNote } from "../server/vault/journal.ts";
import type { CodeFolder, GitStatus, Project, SchoolModule } from "../shared/types.ts";
import { folderState, needsAttention, withMostActiveFirst } from "../src/v2/projects/projects.ts";
import { followedSubjects, grade, groupModules, schoolTab, semesterName, sequenceLabel, shortSemester } from "../src/v2/school/school.ts";
import { createTestVault } from "./helpers.ts";

const link = (note: string) => `obsidian://open?vault=v&file=${encodeURIComponent(note)}`;

test("school: label of a sequence, one note per PDF or not", () => {
  assert.equal(sequenceLabel({ number: 2, link: link("M294/Séquence 2.1 Composants") }), "2.1");
  assert.equal(sequenceLabel({ number: 2, link: link("M294/Séquence 2.1 Composants".normalize("NFD")) }), "2.1");
  assert.equal(sequenceLabel({ number: 3, link: link("M347/Séquence 3") }), "3");
  assert.equal(sequenceLabel({ number: 4, link: "obsidian://%" }), "4");
});

const module = (code: string, year: string, fields: Partial<SchoolModule> = {}): SchoolModule => ({
  code,
  title: code,
  year,
  finished: false,
  active: false,
  category: "",
  color: "",
  sequences: [],
  exams: [],
  nextCourse: null,
  link: "",
  refcard: null,
  ...fields,
});

test("school: modules to come first, the others by year in order", () => {
  const course = (date: string) => ({ nextCourse: { date, start: "07:55", room: "" } });
  const sequence = { number: 1, title: "", examDone: false, hasSource: true, link: "" };
  const { current, years } = groupModules([
    module("M426", "2ème année", course("2027-05-11")),
    module("M347", "2ème année", course("2027-05-10")),
    module("M320", "2ème année", { finished: true }),
    module("M295", "2ème année", { sequences: [sequence] }),
    module("M223", "3ème année"),
    module("M106", "1ère année", { sequences: [sequence] }),
    module("M114", "2ème année", { finished: true, ...course("2027-06-01") }),
  ]);
  assert.deepEqual(
    current.map((m) => m.code),
    ["M347", "M426"],
  );
  assert.deepEqual(
    years.map((y) => [y.name, y.done, y.modules.map((m) => m.code).join(" ")]),
    [
      ["1ère année", true, "M106"],
      ["2ème année", true, "M114 M295 M320"],
      ["3ème année", false, "M223"],
    ],
  );
});

test("school: opens on the week during the courses, on the grades otherwise", () => {
  const free = { week: [{ date: "2026-12-25", courses: [], exams: [] }] };
  assert.equal(schoolTab(null, free), "grades");
  assert.equal(schoolTab(null, { week: [{ ...free.week[0], exams: ["Test 1"] }] }), "week");
  assert.equal(schoolTab("modules", null), "modules");
  assert.equal(schoolTab("nope", null), null); // not known yet
});

test("school: grades and semesters as they are written", () => {
  assert.deepEqual([grade(5), grade(4.525), grade(5.1), grade(0.555)], ["5", "4,53", "5,1", "0,56"]);
  assert.equal(shortSemester("2ème année · 1er semestre"), "2A S1");
  assert.equal(shortSemester("1ère année · 2ème semestre"), "1A S2");
  assert.equal(semesterName("1ère année · 2ème semestre"), "1ère année, semestre 2");
});

test("school: only the subjects that go on are followed", () => {
  const semester = (averages: Record<string, number>) => ({
    name: "",
    average: 5,
    inProgress: false,
    subjects: Object.entries(averages).map(([subject, average]) => ({
      subject,
      average,
      code: null,
      grades: [],
      final: true,
      color: "",
      link: null,
    })),
  });
  const semesters = [
    semester({ M117: 5, Maths: 4.5 }),
    semester({ M117: 5, Maths: 5, Anglais: 5.5 }),
    semester({ M320: 4.5, Maths: 4, Anglais: 5 }),
  ];
  assert.deepEqual(followedSubjects(semesters), [
    { subject: "Maths", points: [4.5, 5, 4] },
    { subject: "Anglais", points: [null, 5.5, 5] },
  ]);
  assert.deepEqual(followedSubjects([]), []);
});

const folder = (git: Partial<GitStatus> | null): CodeFolder => ({
  path: "~/x",
  name: "x",
  modifiedAt: `${new Date().getFullYear()}-03-08`,
  group: null,
  git: git && {
    branch: "main",
    lastCommit: null,
    commitsLast30Days: 0,
    uncommitted: 0,
    unpushed: 0,
    remote: null,
    commitsPerDay: {},
    recentCommits: [],
    ...git,
  },
});

test("projects: state of a folder in one sentence", () => {
  assert.equal(folderState(folder({})), "main, tout est poussé");
  assert.equal(folderState(folder({ unpushed: null })), "main, rien à commiter");
  assert.equal(folderState(folder({ uncommitted: 3, unpushed: 1 })), "main, 3 fichiers pas commités, 1 commit à pousser");
  assert.match(folderState(folder(null)), /^Sans Git, modifié le 8 mars/);
  assert.deepEqual([folder({}), folder(null), folder({ unpushed: 2 })].map(needsAttention), [false, false, true]);
});

test("projects: the most active one comes first", () => {
  const project = (name: string, ...commits: number[]) =>
    ({ name, folders: commits.map((n) => folder({ commitsLast30Days: n })) }) as unknown as Project;
  const names = (list: Project[]) => withMostActiveFirst(list).map((p) => p.name);
  assert.deepEqual(names([project("a", 1), project("b", 2, 3), project("c", 4)]), ["b", "a", "c"]);
  assert.deepEqual(names([project("a"), project("b", 0)]), ["a", "b"]);
});

test("journal: sections, and callouts of the configured types", () => {
  const vault = createTestVault({ journal: { calloutTypes: ["Claude", "jarvis"] } });
  const note = `# Journal
> [!claude] Claude Code, 19.12.2026 (maison) : installer le serveur
> **Demande** : tout [[Pi|installer]]
> **Prochaine étape** : sauvegardes

> [!warning] Attention
> Pas une entrée

## Tri des mails (Jarvis)
> [!jarvis] Jarvis, 07.12.2026 16:25, depuis Telegram
> - **Demande** : trier
> - **Prochaine étape** : aucune

> [!claude] Deuxième entrée`;
  assert.deepEqual(
    parseJournalNote(note, "2026-12-19", "l").map((e) => [e.title, e.request, e.nextStep]),
    [
      ["installer le serveur", "tout installer", "sauvegardes"],
      ["Tri des mails (Jarvis)", "trier", "aucune"],
      ["Deuxième entrée", "", ""],
    ],
  );
  vault.cleanup();
  const plain = createTestVault();
  assert.deepEqual(
    parseJournalNote(note, "2026-12-19", "l").map((e) => e.title),
    ["Tri des mails (Jarvis)"],
  );
  plain.cleanup();
});
