// Activity over 90 days: key figures, heatmaps, most active projects, last commits.
import type { ActivityData, ActivityDay } from "../../../shared/types.ts";
import { activityFigures } from "../../components/Activity.tsx";
import { parseDate, plural } from "../../utils.ts";
import { shortDate } from "../format.ts";

/** One column per week, Monday on top. The lighter, the more there was. */
export function Heatmap({ days, field }: { days: ActivityDay[]; field: "notes" | "commits" }) {
  const max = Math.max(1, ...days.map((d) => d[field]));
  const offset = days.length ? (parseDate(days[0].date).getDay() + 6) % 7 : 0;
  const total = days.reduce((sum, d) => sum + d[field], 0);
  return (
    <div
      className="heatmap"
      role="img"
      aria-label={`${total} ${field === "notes" ? "notes modifiées" : "commits"} en ${days.length} jours`}
    >
      {Array.from({ length: offset }, (_, i) => (
        <i key={i} className="empty" />
      ))}
      {days.map((d) => (
        <i
          key={d.date}
          title={`${shortDate(d.date)} : ${d[field]}`}
          className={d[field] ? "on" : ""}
          style={d[field] ? { opacity: 0.35 + 0.65 * Math.sqrt(d[field] / max) } : undefined}
        />
      ))}
    </div>
  );
}

export function ActivityTab({ data }: { data: ActivityData }) {
  const { activeDays, streak, busiest } = activityFigures(data.days, ["notes", "commits"]);
  const total = (field: "notes" | "commits") => data.days.reduce((sum, d) => sum + d[field], 0);
  const most = Math.max(1, ...data.projects.map((p) => p.commits));
  const figures = [
    { label: "Jours actifs", value: `${activeDays}`, detail: `sur ${data.days.length}` },
    { label: "Série en cours", value: plural(streak, "jour"), detail: "d'affilée" },
    {
      label: "Jour le plus actif",
      value: busiest ? shortDate(busiest.date) : "–",
      detail: busiest ? `${plural(busiest.notes, "note")}, ${plural(busiest.commits, "commit")}` : "rien encore",
    },
  ];
  return (
    <div className="activity">
      <div className="figures">
        {figures.map((f) => (
          <section key={f.label} className="tile">
            <h2>{f.label}</h2>
            <p className="figure">{f.value}</p>
            <p className="muted">{f.detail}</p>
          </section>
        ))}
      </div>
      <div className="columns">
        <section className="tile color-accent">
          <h2>
            Notes modifiées <span>{total("notes")} en 90 jours</span>
          </h2>
          <Heatmap days={data.days} field="notes" />
        </section>
        <section className="tile color-pink">
          <h2>
            Commits <span>{total("commits")} en 90 jours</span>
          </h2>
          <Heatmap days={data.days} field="commits" />
        </section>
        <section className="tile color-pink">
          <h2>Projets les plus actifs</h2>
          {!data.projects.length && <p className="muted">Aucun commit ces 90 derniers jours.</p>}
          <ul className="ranking">
            {data.projects.map((p) => (
              <li key={p.name}>
                {p.link ? <a href={p.link}>{p.name}</a> : <span>{p.name}</span>}
                <div className="gauge">
                  <div style={{ width: `${(p.commits / most) * 100}%`, background: p.color }} />
                </div>
                <strong>{p.commits}</strong>
              </li>
            ))}
          </ul>
        </section>
        <section className="tile color-pink">
          <h2>Derniers commits</h2>
          <ul className="feed">
            {data.commits.map((c) => (
              <li key={c.at + c.message}>
                <span>
                  {c.message}
                  <small>{c.project}</small>
                </span>
                <small>{shortDate(c.at)}</small>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
