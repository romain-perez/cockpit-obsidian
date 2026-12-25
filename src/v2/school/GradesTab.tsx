// Grades: provisional CFC grade, what is needed at the final practical work, averages of each semester.
import { useState } from "react";
import type { CfcGrade, SchoolData, Semester } from "../../../shared/types.ts";
import { useConfig } from "../../config.tsx";
import { capital } from "../format.ts";
import { NoteLink } from "../NoteLink.tsx";
import { Shadow } from "../Shadow.tsx";
import { grade, semesterName, shortSemester } from "./school.ts";

const MIN = 3;
const MAX = 6;
const position = (value: number) => `${((Math.min(Math.max(value, MIN), MAX) - MIN) / (MAX - MIN)) * 100}%`;
const tone = (value: number) => (value < 4 ? "problem" : undefined);

export function GradesTab({ data }: { data: SchoolData }) {
  const { gradesFile } = useConfig();
  const semesters = data.semesters;
  const [chosen, setChosen] = useState(semesters.length - 1);
  if (!semesters.length)
    return (
      <section className="tile">
        <h2>Aucune note trouvée</h2>
        <p className="muted">
          Le Cockpit lit la note <NoteLink path={gradesFile}>{gradesFile}</NoteLink> : une section par semestre et un tableau Branche,
          Moyenne, Notes, Statut.
        </p>
      </section>
    );
  const semester = semesters[Math.min(chosen, semesters.length - 1)];
  const previous = semesters[semesters.indexOf(semester) - 1];
  const change = previous ? semester.average - previous.average : 0;
  const sorted = [...semester.subjects].sort((a, b) => b.average - a.average);
  const tracked = [...new Set(semesters.flatMap((s) => s.subjects.map((x) => x.subject)))]
    .map((subject) => ({ subject, points: semesters.map((s) => s.subjects.find((x) => x.subject === subject)?.average ?? null) }))
    .filter((x) => x.points.filter((p) => p !== null).length >= 2);

  return (
    <div className="grades">
      {data.cfc && <CfcColumn cfc={data.cfc} />}
      <div className="semesters">
        <section className="tile semester">
          <header>
            <div className="chips" role="group" aria-label="Semestre">
              {semesters
                .map((s, i) => ({ s, i }))
                .reverse()
                .map(({ s, i }) => (
                  <button key={s.name} className="button" aria-pressed={s === semester} onClick={() => setChosen(i)}>
                    <span className="wide-only">{semesterName(s.name)}</span>
                    <span className="phone-only">{shortSemester(s.name)}</span>
                  </button>
                ))}
            </div>
            <p>
              <strong className={tone(semester.average)}>{grade(semester.average)}</strong>
              <small>
                moyenne, {semester.inProgress ? "en cours" : "définitive"}
                {previous && ` (${change >= 0 ? "+" : "−"}${grade(Math.abs(change))})`}
              </small>
            </p>
          </header>
          <Bars semester={{ ...semester, subjects: sorted }} />
        </section>
        <div className="grade-facts">
          <section className="tile color-blue">
            <h2>D'un semestre à l'autre</h2>
            <Curve semesters={semesters} />
            <p className="muted small">Moyenne de tout : {grade(semesters.reduce((sum, s) => sum + s.average, 0) / semesters.length)}</p>
          </section>
          <section className="tile color-blue">
            <h2>À retenir</h2>
            <dl>
              <dt>Meilleure branche</dt>
              <dd>
                {sorted[0].subject} {grade(sorted[0].average)}
              </dd>
              <dt>À surveiller</dt>
              <dd>
                {sorted.at(-1)!.subject} {grade(sorted.at(-1)!.average)}
              </dd>
              <dt>À 5 ou plus</dt>
              <dd>
                {sorted.filter((s) => s.average >= 5).length} sur {sorted.length}
              </dd>
              {tracked.map((x) => (
                <div key={x.subject} className="tracked">
                  <dt>{x.subject}, au fil des semestres</dt>
                  <dd>{x.points.map((p) => (p === null ? "–" : grade(p))).join(" → ")}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
        {!data.cfc && <GradesSource />}
      </div>
    </div>
  );
}

/** The note the grades come from. */
function GradesSource() {
  const { gradesFile } = useConfig();
  return (
    <div>
      <NoteLink path={gradesFile}>Ouvrir mes notes d'examen dans Obsidian</NoteLink>
      <p className="muted small">Dossier privé, jamais partagé</p>
    </div>
  );
}

function CfcColumn({ cfc }: { cfc: CfcGrade }) {
  const counted = cfc.domains.filter((d) => d.status !== "exempt");
  const exempt = cfc.domains.filter((d) => d.status === "exempt");
  return (
    <div className="cfc">
      <section className="tile hero">
        <Shadow />
        <h2>Note CFC provisoire</h2>
        <p className="cfc-grade">{cfc.provisional === null ? "–" : grade(cfc.provisional)}</p>
        <p>{cfc.remaining ? `Sans ${cfc.remaining}, pas encore noté` : "Toutes les notes sont connues"}</p>
      </section>
      {cfc.warnings.length > 0 && (
        <section className="tile">
          {cfc.warnings.map((w) => (
            <p key={w} className="problem">
              {w}
            </p>
          ))}
        </section>
      )}
      <section className="tile color-accent">
        <h2>Ce qui la compose</h2>
        {counted.map((d) => (
          <div key={d.key} className="domain">
            <p>
              <span>{d.label}</span>
              <strong className={d.grade === null ? undefined : tone(d.grade)}>{d.grade === null ? "à venir" : grade(d.grade)}</strong>
            </p>
            <div className="gauge">
              <div style={{ width: d.grade === null ? 0 : position(d.grade) }} />
            </div>
            <small>
              {grade(d.weight)} % de la note{d.eliminatory && ", 4 au minimum"}. {capital(d.detail)}
            </small>
          </div>
        ))}
        {exempt.map((d) => (
          <small key={d.key} className="muted">
            {d.label}, {d.detail.replace(" : ", ", ")}
          </small>
        ))}
        <details>
          <summary>Comment c'est calculé</summary>
          <ul className="notes">
            <li>
              Note finale : moyenne pondérée de {counted.map((d) => `${d.label.toLowerCase()} (${d.writtenWeight})`).join(", ")}, arrondie
              au dixième. Comme à l'école, chaque note de module et chaque note semestrielle de maths + anglais est arrondie à la demi-note,
              ainsi que les moyennes des modules et des cours interentreprises.
            </li>
            {cfc.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </details>
      </section>
      {cfc.required.length > 0 && (
        <section className="tile color-accent">
          <h2>Ce qu'il te faut {cfc.remaining === "TPI" ? "au TPI" : `(${cfc.remaining})`}</h2>
          <div className="targets">
            {cfc.required.map((r) => (
              <p key={r.target}>
                <strong>{r.grade === null ? "Trop haut" : grade(r.grade)}</strong>
                <small>pour finir à {grade(r.target)}</small>
              </p>
            ))}
          </div>
        </section>
      )}
      <GradesSource />
    </div>
  );
}

/** Horizontal bars from 3 to 6, with marks at 4 and 5. */
const Bars = ({ semester }: { semester: Semester }) => (
  <ul className="bars">
    {semester.subjects.map((s) => (
      <li key={s.subject} title={s.grades.length ? `Notes : ${s.grades.map(grade).join(", ")}` : undefined}>
        {s.link ? <a href={s.link}>{s.subject}</a> : <span>{s.subject}</span>}
        <div className="bar">
          <div style={{ width: position(s.average), background: s.color }} />
          <i style={{ left: position(4) }} />
          <i style={{ left: position(5) }} />
        </div>
        <strong className={tone(s.average)}>{grade(s.average)}</strong>
      </li>
    ))}
    <li className="scale" aria-hidden="true">
      <span />
      <div>
        {[3, 4, 5, 6].map((mark) => (
          <small key={mark} style={{ left: position(mark) }}>
            {mark}
          </small>
        ))}
      </div>
      <span />
    </li>
  </ul>
);

function Curve({ semesters }: { semesters: Semester[] }) {
  const width = 280,
    margin = 30,
    top = 34,
    bottom = 68;
  const values = semesters.map((s) => s.average);
  const low = Math.min(...values),
    range = Math.max(...values) - low || 1;
  const points = semesters.map((s, i) => ({
    x: semesters.length === 1 ? width / 2 : margin + (i * (width - 2 * margin)) / (semesters.length - 1),
    y: bottom - ((s.average - low) / range) * (bottom - top),
    s,
  }));
  return (
    <svg className="curve" viewBox={`0 0 ${width} 96`} role="img" aria-label={`Moyennes : ${values.map(grade).join(", ")}`}>
      <path d={points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("")} />
      {points.map((p) => (
        <g key={p.s.name}>
          <circle cx={p.x} cy={p.y} r="5" />
          <text x={p.x} y={p.y - 13}>
            {grade(p.s.average)}
          </text>
          <text x={p.x} y="92" className="axis">
            {shortSemester(p.s.name)}
          </text>
        </g>
      ))}
    </svg>
  );
}
