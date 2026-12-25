// School: week, modules, grades, shared drive.
import { useState } from "react";
import type { SchoolData, SchoolModule } from "../../../shared/types.ts";
import { useApi } from "../../api.ts";
import { DriveView } from "../../components/Drive.tsx";
import { Icon } from "../../components/Icon.tsx";
import { useConfig } from "../../config.tsx";
import { daysBetween, longDate, MONTHS, parseDate, relativeDayName } from "../../utils.ts";
import { AppPage, Loading } from "../AppPage.tsx";
import { dayName, hour } from "../format.ts";
import { Sheet, Swatch } from "../Sheet.tsx";
import { GradesTab } from "./GradesTab.tsx";
import { groupModules, SCHOOL_TABS, schoolTab, sequenceLabel } from "./school.ts";

export function SchoolPage({ tab: asked }: { tab: string | null }) {
  const { drive } = useConfig();
  const { data, error, reload } = useApi<SchoolData>("/api/school");
  const tab = schoolTab(asked, data);
  return (
    <AppPage page="school" title="École" tabs={SCHOOL_TABS.filter((t) => t.id !== "drive" || drive.enabled)} active={tab ?? undefined}>
      {!data ? (
        <Loading error={error} />
      ) : tab === "week" ? (
        <WeekTab data={data} />
      ) : tab === "modules" ? (
        <ModulesTab data={data} />
      ) : tab === "drive" ? (
        <div className="reading">
          <DriveView onUploaded={reload} />
        </div>
      ) : (
        <GradesTab data={data} />
      )}
    </AppPage>
  );
}

// ---------------------------------------------------------------- week

function WeekTab({ data }: { data: SchoolData }) {
  const { current } = groupModules(data.modules);
  const busy = data.week.filter((d) => d.courses.length || d.exams.length);
  if (!busy.length) {
    const next = current.find((m) => m.nextCourse);
    return (
      <section className="tile">
        <p className="figure">Pas de cours ces {data.week.length} prochains jours</p>
        {next && (
          <p className="muted">
            {next.code} reprend {longDate(parseDate(next.nextCourse!.date))} à {hour(next.nextCourse!.start)}
          </p>
        )}
      </section>
    );
  }
  return (
    <div className="week">
      {data.week.map((day) => (
        <section key={day.date} className={`tile${day.courses.length || day.exams.length ? "" : " quiet"}`}>
          <h2>{relativeDayName(data.today, day.date)}</h2>
          {day.exams.map((exam) => (
            <p key={exam} className="exam">
              {exam}
            </p>
          ))}
          {!day.courses.length && <p className="muted">Pas de cours</p>}
          <ul className="courses">
            {day.courses.map((course) => (
              <li key={course.code + course.start} style={{ borderColor: course.color }}>
                <strong>{course.link ? <a href={course.link}>{course.label}</a> : course.label}</strong>
                <span>
                  {hour(course.start)} à {hour(course.end)}
                </span>
                <small>{[course.room, course.teacher].filter(Boolean).join(" · ")}</small>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- modules

function ModulesTab({ data }: { data: SchoolData }) {
  const { current, years } = groupModules(data.modules);
  const [open, setOpen] = useState<SchoolModule | null>(null);
  const first = current.find((m) => m.nextCourse)?.nextCourse;
  const title = !current.length
    ? ""
    : current.some((m) => m.active) || !first || daysBetween(data.today, first.date) < 21
      ? "En cours"
      : `À partir de ${MONTHS[parseDate(first.date).getMonth()]}`;
  return (
    <>
      {current.length > 0 && (
        <section className="group color-blue">
          <h2>{title}</h2>
          <div className="module-cards">
            {current.map((m) => (
              <article key={m.code} className="tile module">
                <header>
                  <Swatch color={m.color} />
                  <h3>
                    <a href={m.link}>{m.code}</a>
                  </h3>
                  {m.nextCourse && (
                    <span className="muted">
                      {daysBetween(data.today, m.nextCourse.date) < 7
                        ? `${dayName(data.today, m.nextCourse.date)} ${hour(m.nextCourse.start)}`
                        : longDate(parseDate(m.nextCourse.date))}
                    </span>
                  )}
                </header>
                <ModuleDetails module={m} today={data.today} />
              </article>
            ))}
          </div>
        </section>
      )}
      <section className="group color-accent">
        <h2>Tous les autres modules</h2>
        <div className="years">
          {years.map((year) => (
            <section key={year.name} className="tile quiet">
              <h3>
                {year.name}
                {year.done && ", terminés"}
              </h3>
              <div className="chips">
                {year.modules.map((m) => (
                  <button key={m.code} className="button" onClick={() => setOpen(m)} title={m.title}>
                    <Swatch color={m.color} />
                    {m.code}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>
      {open && (
        <Sheet title={open.code} color={open.color} onClose={() => setOpen(null)}>
          <ModuleDetails module={open} today={data.today} />
          <p className="muted">{[open.category, open.year, open.finished && "terminé"].filter(Boolean).join(" · ")}</p>
          <a className="button action" href={open.link}>
            Ouvrir la note du module
          </a>
        </Sheet>
      )}
    </>
  );
}

/** Title, next exam, sequences and refcard of a module. */
function ModuleDetails({ module: m, today }: { module: SchoolModule; today: string }) {
  const exam = m.exams.find((e) => !e.done && e.date && e.date >= today);
  return (
    <>
      <p className="module-title">{m.title}</p>
      {exam && (
        <p className="exam">
          {exam.name}, {relativeDayName(today, exam.date!).toLowerCase()}
        </p>
      )}
      <div className="chips">
        {m.sequences.map((s, i) => (
          <a
            key={s.link}
            className={`button${s.examDone ? " evaluated" : ""}`}
            href={s.link}
            title={`${s.title}${s.examDone ? ", déjà évaluée" : ""}`}
            aria-label={`Séquence ${sequenceLabel(s)}, ${s.title}${s.examDone ? ", déjà évaluée" : ""}`}
          >
            {i === 0 && "Séquence "}
            {sequenceLabel(s)}
            {s.examDone && <Icon name="ok" size={14} />}
          </a>
        ))}
        {m.refcard && (
          <a className="button refcard" href={m.refcard}>
            Refcard
          </a>
        )}
        {!m.sequences.length && !m.refcard && <span className="muted">Pas encore de séquence</span>}
      </div>
    </>
  );
}
