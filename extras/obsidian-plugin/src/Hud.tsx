// The "Hologramme" screen of the Cockpit inside Obsidian. Independent of Obsidian: data and actions come from props.
import { useCallback, useEffect, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import type { Course, SchoolDay, Task, TodayData, WidgetCourse, WidgetData } from "../../../shared/types.ts";
import {
  clockLabel,
  courseTitle,
  dayLabel,
  examShort,
  gradePosition,
  longDate,
  remainingLabel,
  ringArc,
  schoolDays,
  visibleTasks,
} from "./logic.ts";

export interface HudData {
  widget: WidgetData;
  today: TodayData;
  loadedAt: Date;
}

export interface HudProps {
  load: () => Promise<HudData>;
  /** Opens a link: note of the vault inside Obsidian, anything else outside. */
  onOpen: (link: string, event: MouseEvent) => void;
  /** Page preview of a note (hover). */
  onHover?: (link: string, event: MouseEvent) => void;
  webUrl: string;
  refreshSeconds?: number;
}

const color = (value: string) => ({ "--c": value }) as CSSProperties;

export function Hud({ load, onOpen, onHover, webUrl, refreshSeconds = 60 }: HudProps) {
  const [data, setData] = useState<HudData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  const refresh = useCallback(async () => {
    try {
      setData(await load());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [load]);

  useEffect(() => {
    void refresh();
    const data = window.setInterval(() => void refresh(), refreshSeconds * 1000);
    const clock = window.setInterval(() => setNow(new Date()), 15_000);
    return () => {
      window.clearInterval(data);
      window.clearInterval(clock);
    };
  }, [refresh, refreshSeconds]);

  // Link props: click opens, hover previews (only for links that exist); keeps the element's own class
  const linkProps: LinkProps = (link, className = "") =>
    link
      ? {
          role: "link",
          tabIndex: 0,
          className: `${className} cockpit-link`.trim(),
          onClick: (e: MouseEvent) => onOpen(link, e),
          onMouseOver: (e: MouseEvent) => onHover?.(link, e),
          onKeyDown: (e: KeyboardEvent) => {
            if (e.key === "Enter") onOpen(link, e as unknown as MouseEvent);
          },
        }
      : { className };

  return (
    <div className="cockpit-hud">
      <header className="cockpit-top">
        <span className="cockpit-brand">COCKPIT</span>
        <span className={`cockpit-sys${error ? " offline" : ""}`}>
          <i />
          {error ? "HORS LIGNE" : data ? `EN LIGNE · DONNÉES ${clockLabel(data.loadedAt)}` : "CONNEXION…"}
        </span>
        <span className="cockpit-clock">{clockLabel(now)}</span>
        <span className="cockpit-date">{longDate(now)}</span>
      </header>

      {error && (
        <section className="cockpit-panel cockpit-error">
          <div className="cockpit-label">Serveur du Cockpit injoignable</div>
          <p>
            Le plugin lit ses données sur <code>{webUrl}</code>. Vérifie que le service tourne (<code>systemctl --user status cockpit</code>
            ) ou l'adresse dans les réglages du plugin.
          </p>
          <p className="cockpit-muted">{error}</p>
          <button className="cockpit-button" onClick={() => void refresh()}>
            Réessayer
          </button>
        </section>
      )}

      {data && (
        <>
          <CurrentCourse data={data} linkProps={linkProps} />
          <div className="cockpit-cols">
            <Week days={schoolDays(data.today.school.week)} today={data.today.school.today} linkProps={linkProps} />
            <Tasks tasks={data.today.tasks} linkProps={linkProps} />
          </div>
          <Cfc data={data} />
        </>
      )}

      <nav className="cockpit-dock" aria-label="Espaces">
        <span className="on">Aujourd'hui</span>
        <button onClick={() => void refresh()}>Actualiser</button>
        <button onClick={(e) => onOpen(webUrl, e)}>Version web ↗</button>
      </nav>
    </div>
  );
}

type LinkProps = (link: string | null | undefined, className?: string) => Record<string, unknown>;

function CurrentCourse({ data, linkProps }: { data: HudData; linkProps: LinkProps }) {
  const { now, next, following } = data.widget;
  const shown = now ?? next;
  const after = now ? next : following[0];
  const modules = data.today.school.modules;
  const moduleLink = (course: WidgetCourse | null) => modules.find((m) => m.code === course?.code)?.link ?? null;
  if (!shown)
    return (
      <section className="cockpit-panel">
        <div className="cockpit-label">Cours</div>
        <p className="cockpit-muted">Aucun cours dans les deux prochaines semaines.</p>
      </section>
    );
  const arc = ringArc(now?.progress ?? 0, 48);
  return (
    <section className="cockpit-panel" style={color(shown.color)}>
      <div className="cockpit-label">{now ? "En cours" : `Prochain cours · ${shown.day}`}</div>
      <div className="cockpit-now">
        {now && (
          <div className="cockpit-ring" aria-label={`${Math.round(now.progress * 100)} % du cours écoulé`}>
            <svg viewBox="0 0 112 112">
              <circle cx="56" cy="56" r="48" className="track" />
              <circle
                cx="56"
                cy="56"
                r="48"
                className="arc"
                strokeDasharray={arc.length.toFixed(1)}
                strokeDashoffset={arc.offset.toFixed(1)}
              />
              <circle cx="56" cy="56" r="39" className="inner" />
            </svg>
            <div className="value">
              <b>{remainingLabel(now.remainingMinutes)}</b>
              <small>RESTANT</small>
            </div>
          </div>
        )}
        <div className="cockpit-course">
          <span {...linkProps(moduleLink(shown), "code")}>{shown.label}</span>
          <span className="title">{courseTitle(shown, modules)}</span>
          <span className="meta">
            {shown.start} → {shown.end} · {shown.room}
            {shown.teacher ? ` · ${shown.teacher}` : ""}
          </span>
          {after && (
            <div className="cockpit-next" style={color(after.color)}>
              <span className="dot" />
              ENSUITE{" "}
              <b>
                {after.day === "aujourd'hui" ? "" : `${after.day} `}
                {after.start} {after.label}
              </b>{" "}
              · {after.roomShort || after.room}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Week({ days, today, linkProps }: { days: SchoolDay[]; today: string; linkProps: LinkProps }) {
  return (
    <section className="cockpit-panel">
      <div className="cockpit-label">Semaine</div>
      <div className="cockpit-week">
        {days.map((day) => (
          <div key={day.date} className={`cockpit-day${day.date === today ? " today" : ""}`}>
            <span className="d">{dayLabel(day.date)}</span>
            {day.courses.length === 0 && day.exams.length === 0 && <span className="cockpit-chip free">libre</span>}
            {day.courses.map((course: Course) => (
              <span key={course.code + course.start} style={color(course.color)} {...linkProps(course.link, "cockpit-chip")}>
                <span className="dot" />
                {course.label}
              </span>
            ))}
            {day.exams.map((exam) => (
              <span key={exam} className="cockpit-chip exam" title={exam}>
                ▲ {examShort(exam)}
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function Tasks({ tasks, linkProps }: { tasks: Task[]; linkProps: LinkProps }) {
  const { shown, more } = visibleTasks(tasks);
  return (
    <section className="cockpit-panel">
      <div className="cockpit-label">À faire · {tasks.length}</div>
      {tasks.length === 0 ? (
        <p className="cockpit-muted">Rien à faire pour l'instant.</p>
      ) : (
        <div className="cockpit-tasks">
          {shown.map((task) => (
            <div
              key={task.id}
              className={`cockpit-task ${task.severity}`}
              style={color(task.severity === "urgent" ? "var(--cockpit-exam)" : task.color)}
            >
              <i />
              <span {...linkProps(task.link)} title={task.detail}>
                {task.title}
              </span>
              <span className="when">{task.when}</span>
            </div>
          ))}
          {more > 0 && <span className="cockpit-muted">+ {more} autres dans la version web</span>}
        </div>
      )}
    </section>
  );
}

function Cfc({ data }: { data: HudData }) {
  const cfc = data.today.school.cfc;
  if (!cfc || cfc.provisional === null) return null;
  return (
    <section className="cockpit-panel">
      <div className="cockpit-label">Note CFC provisoire · reste : {cfc.remaining}</div>
      <div className="cockpit-cfc">
        <b>{cfc.provisional.toFixed(1)}</b>
        <div className="scale">
          <div className="bar">
            <span style={{ width: `${gradePosition(cfc.provisional)}%` }} />
          </div>
          <div className="ticks">
            <span>4</span>
            <span>4.5</span>
            <span>5</span>
            <span>5.5</span>
            <span>6</span>
          </div>
        </div>
      </div>
    </section>
  );
}
