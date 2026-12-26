// Data contract between the server and the browser.
// Field names are in English; the values meant for the user (titles, labels, details) are in French.

import type { Favorite } from "./favorites.ts";
import type { FinanceMonth, FinanceReview } from "./finances.ts";

// ---------------------------------------------------------------- configuration

/** Configuration exposed to the browser (no secrets, no absolute paths). */
/** Identity of a module of the Cockpit (GET /api/modules, plan v2). */
export interface ModuleInfo {
  id: string; // lower case, digits, dashes: also the URL /api/<id> and the key in cockpit.config.json
  name: string; // shown in the interface (French)
  version: string;
  icon: string; // name of an icon of src/components/Icon.tsx
  description: string; // one sentence, French
}

export interface PublicConfig {
  vaultName: string;
  language: string;
  agendaFile: string;
  gradesFile: string;
  projectsFolder: string;
  drive: { enabled: boolean; remoteLabel: string; commandName: string; webUrl: string | null };
  google: { enabled: boolean; personalCalendar: string; coursesCalendar: string };
  jarvis: boolean; // the conversation with Jarvis is available (config: jarvis)
  servers: boolean; // the servers page is available (config: jarvis)
  agendaReminders: string[]; // "Une heure avant"… (config: agenda.reminders)
  desktop: boolean; // the server runs on the user's computer: it opens notes and folders itself
  devices: boolean; // devices are allowed one by one (config: server.deviceAccess)
}

// ---------------------------------------------------------------- devices

export type DeviceState = { status: "allowed" } | { status: "waiting"; code: string; key?: string } | { status: "unknown" };

export interface DeviceInfo {
  id: string;
  name: string;
  added: number; // ms
  seen: number; // ms, within a day
  widgets: boolean; // a key for the phone widgets: reads /api/widgets only
  current: boolean; // the one asking
}
export interface DeviceRequest {
  id: string;
  name: string;
  code: string;
  widgets: boolean;
}
export interface DevicesData {
  devices: DeviceInfo[];
  requests: DeviceRequest[];
}

// ---------------------------------------------------------------- school

/** A block of consecutive periods of the same course. */
export interface Course {
  code: string; // "M165", "MATH"
  label: string; // "M165", "Maths"
  start: string; // "07:55"
  end: string; // "12:00"
  room: string; // "F119 Labo ICT"
  teacher: string; // "" if unknown
  color: string;
  link: string | null; // obsidian:// link to the module note
}

export interface SchoolDay {
  date: string; // "2026-11-17"
  courses: Course[];
  exams: string[]; // ["Test 3 · M295"]
}

export interface Sequence {
  number: number;
  title: string;
  examDone: boolean; // front matter « examen passé: true »
  hasSource: boolean; // a « Source : [[…pdf]] » line exists
  link: string;
}

export interface ModuleExam {
  name: string; // "Test 3"
  date: string | null;
  done: boolean; // ticked in the module note
}

export interface SchoolModule {
  code: string;
  title: string;
  year: string; // "2ème année"
  finished: boolean;
  active: boolean; // has courses around today
  category: string;
  color: string;
  sequences: Sequence[];
  exams: ModuleExam[];
  nextCourse: { date: string; start: string; room: string } | null;
  link: string;
  refcard: string | null;
}

export type Severity = "urgent" | "warning" | "info";

export interface Task {
  id: string;
  title: string;
  detail: string;
  when: string; // "ven. 20", "en retard"…
  severity: Severity;
  color: string;
  link?: string;
  fingerprint: string; // changes with the title or the detail: a hidden task comes back when it changes
  tick?: { module: string; exam: string }; // "done" ticks this exam in the module note
}

export interface DriveFiles {
  added: string[];
  modified: string[];
  deleted: string[];
}

export interface DriveStatus {
  state: "upToDate" | "pending" | "checking" | "unknown";
  detail: string; // "à jour", "3 nouveaux, 1 modifié"
  checkedAt: string | null;
  running: boolean;
  files: DriveFiles;
  output: string; // raw output of the last check
}

export interface DriveUpload {
  running: boolean;
  lines: string[];
  exitCode: number | null;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface SubjectGrade {
  subject: string; // "M346", "Maths"
  code: string | null;
  average: number;
  grades: number[]; // detailed grades if known (weights unfolded)
  final: boolean;
  color: string;
  link: string | null;
}

export interface Semester {
  name: string;
  average: number;
  inProgress: boolean;
  subjects: SubjectGrade[];
}

export type CfcDomainKey = "practicalWork" | "generalEducation" | "itSkills" | "extendedBasics";

/** One qualification area of the final CFC grade. */
export interface CfcDomain {
  key: CfcDomainKey;
  label: string; // "Travail pratique (TPI)"
  writtenWeight: number; // weight in the ordinance, in %
  weight: number; // real share of the final grade, in % (exempted areas removed)
  grade: number | null; // null: not graded yet (or exempted)
  status: "known" | "pending" | "exempt";
  eliminatory: boolean; // must be at least 4
  detail: string; // "modules 5 (14 modules), CIE 5.5 (4 modules)"
}

/** Grade needed on the domains not graded yet to finish with a target final grade. */
export interface CfcRequirement {
  target: number;
  grade: number | null; // null: impossible (more than 6 needed)
  alreadySure: boolean; // reached even with the minimum grade
}

export interface CfcGrade {
  provisional: number | null; // weighted mean of the graded domains, rounded to a tenth
  domains: CfcDomain[];
  remaining: string; // "TPI" or "TPI et culture générale"
  required: CfcRequirement[];
  warnings: string[];
  assumptions: string[];
}

export interface SchoolData {
  generatedAt: string;
  today: string;
  week: SchoolDay[];
  modules: SchoolModule[];
  tasks: Task[];
  hiddenTasks: Task[]; // marked as done by the user, until they change
  drive: DriveStatus;
  semesters: Semester[];
  cfc: CfcGrade | null;
}

// ---------------------------------------------------------------- projects

export interface GitStatus {
  branch: string;
  lastCommit: { date: string; message: string } | null;
  commitsLast30Days: number;
  uncommitted: number;
  unpushed: number | null; // null: no upstream branch
  remote: string | null;
  commitsPerDay: Record<string, number>;
  recentCommits: { at: string; message: string }[]; // last commits of the 90 days, without merges (at = ISO date-time)
}

export interface CodeFolder {
  path: string; // "~/github/portfolio"
  name: string;
  git: GitStatus | null;
  modifiedAt: string;
  group: string | null; // folders without a project sheet: group of their code root ("École", "Privé"…)
}

export interface CodeFolderGroup {
  name: string;
  folders: CodeFolder[];
}

export interface Project {
  name: string;
  sheet: string; // obsidian:// link to the project sheet
  status: string;
  nextStep: string;
  folders: CodeFolder[];
  repository: string | null;
  knowledgeBase: string | null;
  archived: boolean;
  color: string;
  updated: string;
}

export interface ProjectsData {
  projects: Project[];
  otherFolders: CodeFolder[];
  otherFolderGroups: CodeFolderGroup[]; // same folders, by code root, in the order of the configuration
}

// ---------------------------------------------------------------- vault, personal, journal, search

export interface NoteSummary {
  title: string;
  path: string;
  link: string;
  modifiedAt: string;
}

export interface PersonalFolder {
  name: string;
  noteCount: number;
  recent: NoteSummary[];
  link: string | null;
}

export interface PersonalData {
  folders: PersonalFolder[];
  recent: NoteSummary[];
}

export interface JournalEntry {
  date: string;
  title: string;
  request: string;
  nextStep: string;
  link: string;
}

export interface ActivityDay {
  date: string;
  notes: number;
  commits: number;
}

/** Commits of one project (or code folder without a sheet) over the 90 days. */
export interface ProjectActivity {
  name: string;
  color: string;
  commits: number;
  link: string | null; // project sheet
}

export interface CommitEntry {
  at: string; // ISO date-time
  project: string;
  color: string;
  message: string;
}

export interface ActivityData {
  journal: JournalEntry[];
  days: ActivityDay[];
  projects: ProjectActivity[]; // most active first, only those with commits
  commits: CommitEntry[]; // most recent first
}

export type VaultArea = "school" | "assistant" | "personal" | "other";

export interface SearchResult {
  title: string;
  path: string;
  area: VaultArea;
  link: string;
  excerpt: { before: string; match: string; after: string } | null;
}

// ---------------------------------------------------------------- agenda and calendar

export type AgendaEventType = "appointment" | "exam";

export interface AgendaEvent {
  id: string; // stable hash of the row
  date: string;
  start: string; // "" = whole day
  end: string;
  endDate: string; // last day of an event over several days ("" = same day as date)
  type: AgendaEventType;
  title: string;
  place: string;
  module: string; // "M295" for an exam (optional)
  note: string;
  color: string;
}

export interface CalendarExam {
  title: string;
  code: string | null;
  start: string;
  color: string;
  link: string | null;
  agendaId: string | null; // set when the exam comes from the agenda (can be edited or removed from the Cockpit)
  event: AgendaEvent | null; // the agenda row itself, for the edit form
}

export interface CalendarDay {
  date: string;
  courses: Course[];
  exams: CalendarExam[];
  events: AgendaEvent[];
}

export interface CalendarData {
  days: CalendarDay[];
  modules: { code: string; title: string }[];
  agendaLink: string;
}

export interface TodayData {
  school: SchoolData;
  projects: Project[];
  tasks: Task[];
  hiddenTasks: Task[];
  journal: JournalEntry[];
}

// ---------------------------------------------------------------- Google

export interface GoogleStatus {
  enabled: boolean;
  hasClient: boolean;
  connected: boolean;
  running: boolean;
  lastSync: string | null;
  summary: string;
  error: string | null;
}

export interface ScheduleSource {
  file: string | null;
  online: boolean;
  updatedAt: string | null;
  error: string | null;
}

// ---------------------------------------------------------------- favorites

export interface FavoritesData {
  favorites: Favorite[]; // in the order of the note
  link: string | null; // opens the note in Obsidian; null: no note yet
}

// ---------------------------------------------------------------- finances

export interface FinancesData {
  today: string;
  months: FinanceMonth[];
  reviews: FinanceReview[];
  canReview: boolean; // the note of the reviews exists
  planFile: string | null;
  reviewFile: string | null;
  problem: string | null; // why there is no month to show
}

/** Other side of the home tile. */
export interface FinancesSummary {
  problem: string | null;
  month: {
    name: string;
    end: string;
    living: number | null;
    next: { label: string; amount: number; due: string | null } | null;
  } | null;
}

// ---------------------------------------------------------------- Jarvis

/** Where a question was asked from ("local": desktop bar or terminal, "voice": spoken). */
export type JarvisSource = "local" | "telegram" | "voice" | "cockpit";

export interface JarvisExchange {
  question: string;
  answer: string;
  failed: boolean;
  source: JarvisSource;
  askedAt: string | null; // ISO date-time
  added: { date: string; start: string; title: string }[]; // events really in the agenda
}

export interface JarvisState {
  /** False: Jarvis does not answer, the exchanges are the last known ones. */
  reachable: boolean;
  error: string | null;
  busy: boolean;
  activity: string; // "lit l'agenda", while busy
  current: { question: string; source: JarvisSource } | null; // question being answered
  pending: { id: string; command: string; description: string } | null; // waits for an approval
  exchanges: JarvisExchange[]; // oldest first
}

// ---------------------------------------------------------------- servers

export interface ServerGauge {
  id: "battery" | "temperature" | "memory" | "disk";
  name: string;
  value: string; // "41 °C", "111 Go libres"
  percent: number; // length of the bar
  high: boolean; // worth a look
}

export interface ServerService {
  name: string;
  description: string;
  running: boolean | null; // null: unknown (machine off, or no report)
  restart: string | null; // action to send, null: no button
  restartNote: string;
  link: string | null;
}

export interface ServerMachine {
  id: string;
  name: string;
  model: string;
  online: boolean | null; // null: can't be judged (home network down)
  lastSeen: number | null; // epoch, seconds
  uptime: number | null; // seconds
  plugged: boolean | null;
  gauges: ServerGauge[];
  services: ServerService[];
  others: string[]; // running containers without an entry in the configuration
}

export interface ServerAlert {
  key: string;
  title: string;
  start: number; // epoch, seconds
  end: number | null; // null: still going on
  critical: boolean; // something is really down: red banner on the home page
}

export interface ServersData {
  /** False: Jarvis does not answer, what follows is the last known state (or nothing). */
  reachable: boolean;
  error: string | null;
  checkedAt: number | null; // epoch, seconds
  stale: boolean; // the watcher stopped: the report can't be trusted
  site: { url: string | null; ok: boolean } | null;
  machines: ServerMachine[];
  backups: { id: string; name: string; last: number | null; ok: boolean }[];
  alerts: ServerAlert[]; // most recent first
}

// ---------------------------------------------------------------- desktop bar widget

export interface WidgetCourse {
  code: string;
  label: string; // "M295", "Maths"
  date: string;
  day: string; // "aujourd'hui", "demain", "ven. 20"
  start: string;
  end: string;
  room: string;
  roomShort: string; // "F119"
  teacher: string;
  color: string;
}

export interface WidgetData {
  now: (WidgetCourse & { progress: number; remainingMinutes: number }) | null; // course in progress
  next: WidgetCourse | null; // next course after the current one (or the next one if none in progress)
  following: WidgetCourse[]; // the courses after the first one shown
  exam: { title: string; date: string; day: string; inDays: number } | null; // within 7 days
  tasks: number;
  url: string; // address of the Cockpit
}

// ---------------------------------------------------------------- phone widgets (GET /api/widgets/<name>)
// Drawn by public/cockpit-widget.js. "until": local time after which the phone drops the line by itself.

export interface WidgetEvent {
  date: string;
  start: string; // "" = whole day
  title: string;
  until: string; // "2026-12-27T14:00"
}
export interface WidgetsAgenda {
  events: WidgetEvent[];
}
export interface WidgetsServers {
  title: string; // "Tout est en ordre"
  detail: string;
  machines: { name: string; value: string; percent: number | null }[]; // null: no gauge to show
}
export interface WidgetsSchool {
  courses: { label: string; title: string; room: string; date: string; start: string; until: string }[];
  grade: number | null; // provisional CFC grade
  back: { code: string; date: string } | null; // next course, further than the days above
  exam: { title: string; date: string } | null;
}
export interface WidgetsTasks {
  total: number;
  tasks: { title: string; when: string }[];
}
export interface WidgetsProjects {
  total: number;
  projects: { name: string; next: string }[];
}
export interface WidgetsFinances {
  problem: string | null;
  end: string;
  living: string | null; // "250.00"
  next: { label: string; amount: string } | null;
  paid: number;
  toPay: number;
}
export interface WidgetsFavorites {
  favorites: { name: string; url: string }[];
}
export interface WidgetsJarvis {
  text: string;
  askedAt: string | null;
}
