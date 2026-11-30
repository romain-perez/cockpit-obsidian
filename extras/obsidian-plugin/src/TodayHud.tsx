// "Aujourd'hui · Accueil" of the plugin, in "Hologramme" style: current course with a progress ring,
// next course, school week with exams, tasks and provisional CFC grade. Note links are plain obsidian:// links:
// the Cockpit opens them in Obsidian (click) and the plugin shows their preview (hover).
import type { CSSProperties, ReactNode } from "react";
import type { Course, SchoolDay, Task, TodayData, WidgetCourse, WidgetData } from "../../../shared/types.ts";
import { useApi } from "../../../src/api.ts";
import { courseTitle, dayLabel, examShort, gradePosition, remainingLabel, ringArc, schoolDays, visibleTasks } from "./logic.ts";

const color = (value: string) => ({ "--c": value }) as CSSProperties;

/** A note link when there is one, plain text otherwise. */
function NoteLink({ link, className, title, children }: { link?: string | null; className?: string; title?: string; children: ReactNode }) {
  return link ? (
    <a href={link} className={className} title={title}>
      {children}
    </a>
  ) : (
    <span className={className} title={title}>
      {children}
    </span>
  );
}

export function TodayHud({ today }: { today: TodayData }) {
  // The widget route gives the course in progress with its progress (computed by the server clock)
  const widget = useApi<WidgetData>("/api/widget");
  return (
    <div className="hud">
      {widget.data ? (
        <CurrentCourse widget={widget.data} today={today} />
      ) : (
        <section className="hud-panel">
          <div className="hud-label">Cours</div>
          <p className="hud-muted">{widget.error ?? "Lecture…"}</p>
        </section>
      )}
      <div className="hud-cols">
        <Week days={schoolDays(today.school.week)} today={today.school.today} />
        <Tasks tasks={today.tasks} />
      </div>
      <Cfc today={today} />
    </div>
  );
}

function CurrentCourse({ widget, today }: { widget: WidgetData; today: TodayData }) {
  const { now, next, following } = widget;
  const shown = now ?? next;
  const after = now ? next : following[0];
  const modules = today.school.modules;
  const moduleLink = (course: WidgetCourse) => modules.find((m) => m.code === course.code)?.link ?? null;
  if (!shown)
    return (
      <section className="hud-panel">
        <div className="hud-label">Cours</div>
        <p className="hud-muted">Aucun cours dans les deux prochaines semaines.</p>
      </section>
    );
  const arc = ringArc(now?.progress ?? 0, 48);
  return (
    <section className="hud-panel" style={color(shown.color)}>
      <div className="hud-label">{now ? "En cours" : `Prochain cours · ${shown.day}`}</div>
      <div className="hud-now">
        {now && (
          <div className="hud-ring" aria-label={`${Math.round(now.progress * 100)} % du cours écoulé`}>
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
        <div className="hud-course">
          <NoteLink link={moduleLink(shown)} className="code">
            {shown.label}
          </NoteLink>
          <span className="title">{courseTitle(shown, modules)}</span>
          <span className="meta">
            {shown.start} → {shown.end} · {shown.room}
            {shown.teacher ? ` · ${shown.teacher}` : ""}
          </span>
          {after && (
            <div className="hud-next" style={color(after.color)}>
              <span className="hud-dot" />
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

function Week({ days, today }: { days: SchoolDay[]; today: string }) {
  return (
    <section className="hud-panel">
      <div className="hud-label">Semaine</div>
      <div className="hud-week">
        {days.map((day) => (
          <div key={day.date} className={`hud-day${day.date === today ? " today" : ""}`}>
            <span className="d">{dayLabel(day.date)}</span>
            {day.courses.length === 0 && day.exams.length === 0 && <span className="hud-chip free">libre</span>}
            {day.courses.map((course: Course) => (
              <NoteLink key={course.code + course.start} link={course.link} className="hud-chip">
                <span className="hud-dot" style={color(course.color)} />
                {course.label}
              </NoteLink>
            ))}
            {day.exams.map((exam) => (
              <span key={exam} className="hud-chip exam" title={exam}>
                ▲ {examShort(exam)}
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function Tasks({ tasks }: { tasks: Task[] }) {
  const { shown, more } = visibleTasks(tasks);
  return (
    <section className="hud-panel">
      <div className="hud-label">À faire · {tasks.length}</div>
      {tasks.length === 0 ? (
        <p className="hud-muted">Rien à faire pour l'instant.</p>
      ) : (
        <div className="hud-tasks">
          {shown.map((task) => (
            <div
              key={task.id}
              className={`hud-task ${task.severity}`}
              style={color(task.severity === "urgent" ? "var(--hud-exam)" : task.color)}
            >
              <i />
              <NoteLink link={task.link} title={task.detail}>
                {task.title}
              </NoteLink>
              <span className="when">{task.when}</span>
            </div>
          ))}
          {more > 0 && <span className="hud-muted">+ {more} autres dans « À faire »</span>}
        </div>
      )}
    </section>
  );
}

function Cfc({ today }: { today: TodayData }) {
  const cfc = today.school.cfc;
  if (!cfc || cfc.provisional === null) return null;
  return (
    <section className="hud-panel">
      <div className="hud-label">Note CFC provisoire · reste : {cfc.remaining}</div>
      <div className="hud-cfc">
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
