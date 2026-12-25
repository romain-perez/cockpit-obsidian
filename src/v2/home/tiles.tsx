// Tiles of the home page. Adding one = a component here + a line in TILES.
import type { ComponentType } from "react";
import type { HomeLayout } from "../../../shared/home-layout.ts";
import type { SchoolData, Task, TodayData } from "../../../shared/types.ts";
import { dayName, hour } from "../format.ts";
import { parseDate } from "../../utils.ts";
import { postNow, useUndo } from "../undo.tsx";

export interface TileProps {
  today: TodayData | null;
  reload: () => void;
}

export interface TileDefinition {
  id: string;
  name: string;
  color: "accent" | "blue" | "pink" | "text";
  /** Where the title leads (nothing yet: the tile is a placeholder). */
  href?: string;
  size: "small" | "wide";
  content: ComponentType<TileProps>;
}

const Waiting = () => <p className="muted">Lecture du vault…</p>;

// ---------------------------------------------------------------- tasks

const SHOWN_TASKS = 4;

function TasksTile({ today, reload }: TileProps) {
  const { defer, isPending } = useUndo();
  if (!today) return <Waiting />;
  // A checked task stays visible, crossed out, as long as "Annuler" is possible
  const tasks = today.tasks;
  const check = (task: Task) =>
    defer({
      id: `task-${task.id}`,
      label: task.tick ? "Test coché dans la note du module" : "Tâche faite",
      commit: async () => {
        await (task.tick
          ? postNow("/api/tasks/tick", task.tick)
          : postNow("/api/tasks/dismiss", { id: task.id, fingerprint: task.fingerprint }));
        reload();
      },
    });
  if (!tasks.length) return <p className="muted">Rien à faire pour l'instant.</p>;
  return (
    <>
      <ul className="tasks">
        {tasks.slice(0, SHOWN_TASKS).map((task) => {
          const done = isPending(`task-${task.id}`);
          return (
            <li key={task.id} className={`${done ? "done" : ""} ${task.severity}`}>
              <label>
                <input type="checkbox" checked={done} disabled={done} onChange={() => check(task)} />
                <span>
                  {task.title}
                  <small>{[task.when, task.detail].filter(Boolean).join(" · ")}</small>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {tasks.length > SHOWN_TASKS && (
        <a className="more" href="/#today/tasks">
          Voir {tasks.length - SHOWN_TASKS === 1 ? "la dernière" : `les ${tasks.length - SHOWN_TASKS} autres`}
        </a>
      )}
    </>
  );
}

// ---------------------------------------------------------------- school

/** Next course within the days loaded (two weeks), not finished yet. */
function nextCourse(school: SchoolData) {
  const now = new Date().toTimeString().slice(0, 5);
  for (const day of school.week)
    for (const course of day.courses) if (day.date > school.today || course.end > now) return { date: day.date, ...course };
  return null;
}

function SchoolTile({ today }: TileProps) {
  if (!today) return <Waiting />;
  const { school } = today;
  const course = nextCourse(school);
  if (course)
    return (
      <>
        <p className="figure">{course.label}</p>
        <p className="muted">
          {dayName(school.today, course.date)} à {hour(course.start)}
          {course.room && `, ${course.room}`}
        </p>
      </>
    );
  const back = school.modules.filter((m) => m.nextCourse).sort((a, b) => a.nextCourse!.date.localeCompare(b.nextCourse!.date))[0];
  return (
    <>
      {school.cfc?.provisional != null ? (
        <>
          <p className="figure">{school.cfc.provisional.toLocaleString("fr-CH", { minimumFractionDigits: 1 })}</p>
          <p>note CFC provisoire</p>
        </>
      ) : (
        <p className="figure">Pas de cours</p>
      )}
      {back && (
        <p className="muted">
          {back.code} reprend{" "}
          {parseDate(back.nextCourse!.date).toLocaleDateString("fr-CH", { weekday: "long", day: "numeric", month: "long" })}
        </p>
      )}
    </>
  );
}

// ---------------------------------------------------------------- projects

function ProjectsTile({ today }: TileProps) {
  if (!today) return <Waiting />;
  if (!today.projects.length) return <p className="muted">Aucun projet actif.</p>;
  return (
    <ul className="pairs">
      {today.projects.map((project) => (
        <li key={project.name}>
          <a href={project.sheet}>{project.name}</a>
          <span title={project.status}>{project.status}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- finances and the others to come

const soon = (text: string) => () => <p className="muted">{text}</p>;

/** In the default order. The agenda is not here: it is always the main tile. */
export const TILES: readonly TileDefinition[] = [
  { id: "servers", name: "Serveurs", color: "accent", size: "small", content: soon("Le Pi et le Mac, à une prochaine étape") },
  { id: "school", name: "École", color: "blue", href: "/#school", size: "small", content: SchoolTile },
  { id: "tasks", name: "À faire", color: "text", href: "/#today/tasks", size: "wide", content: TasksTile },
  { id: "projects", name: "Projets", color: "pink", href: "/#projects/list", size: "small", content: ProjectsTile },
  { id: "finances", name: "Finances", color: "accent", size: "small", content: soon("Reste du mois, quand le module existera") },
  { id: "favorites", name: "Favoris", color: "blue", size: "wide", content: soon("Tes liens internet, à une prochaine étape") },
  {
    id: "jarvis",
    name: "Jarvis",
    color: "accent",
    href: "#jarvis",
    size: "wide",
    content: soon("Sa conversation et sa voix, à une prochaine étape"),
  },
];

export const DEFAULT_LAYOUT: HomeLayout = TILES.map(({ id, size }) => ({ id, size, hidden: false }));
export const isPlaceholder = (tile: TileDefinition) => !tile.href || tile.id === "jarvis";
