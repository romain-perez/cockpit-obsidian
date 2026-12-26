// Finances: the month (from one salary to the next), the year, what to pay, debts, savings and the monthly review.
import { useEffect, useState, type ReactNode } from "react";
import {
  chf,
  incomeOf,
  livingOf,
  monthAt,
  plannedSpending,
  total,
  type FinanceItem,
  type FinanceMonth,
  splitLabel,
} from "../../../shared/finances.ts";
import type { FinancesData } from "../../../shared/types.ts";
import { forcedDate, post, useApi } from "../../api.ts";
import { Icon } from "../../components/Icon.tsx";
import { daysBetween, parseDate, plural } from "../../utils.ts";
import { AppPage, Loading } from "../AppPage.tsx";
import { NoteLink } from "../NoteLink.tsx";
import { Shadow } from "../Shadow.tsx";
import { debtsOf, missingReview, PARTS, partsOf, savingsOf } from "./finances.ts";
import { gapText, ReviewForm } from "./ReviewForm.tsx";

const longDay = (iso: string) => parseDate(iso).toLocaleDateString("fr-CH", { day: "numeric", month: "long" });
const monthLink = (month: FinanceMonth) => `#finances/${month.key}`;

export function FinancesPage({ tab }: { tab: string | null }) {
  const { data: read, error } = useApi<FinancesData>("/api/finances");
  const [data, setData] = useState<FinancesData | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  useEffect(() => {
    if (read) setData(read);
  }, [read]);

  /** Sends a change; resolves to what went wrong, or null. */
  const change = async (route: string, body: unknown): Promise<string | null> => {
    try {
      const response = await post(`/api/finances${route}${forcedDate ? `?date=${forcedDate}` : ""}`, body);
      if (!response.ok) return (await response.text()) || "Action impossible.";
      setData((await response.json()) as FinancesData);
      return null;
    } catch {
      return "Le Cockpit ne répond pas : rien n'est enregistré.";
    }
  };
  const tick = async (item: FinanceItem) => setProblem(await change("/tick", { id: item.id, done: !item.done }));

  const month = data && (data.months.find((m) => m.key === tab) ?? monthAt(data.months, data.today));
  if (!data || !month)
    return (
      <AppPage page="finances" title="Finances">
        {!data ? (
          <Loading error={error} />
        ) : (
          <section className="tile">
            <p>Rien à afficher pour l'instant.</p>
            <p className="muted">{data.problem}</p>
          </section>
        )}
      </AppPage>
    );

  const { months, today, reviews } = data;
  const index = months.indexOf(month);
  const step = (to: FinanceMonth | undefined, icon: "left" | "right", label: string) => (
    <a className="button" href={to && monthLink(to)} aria-disabled={!to} aria-label={label}>
      <Icon name={icon} size={18} />
    </a>
  );
  /** Same height whatever the month: see .month-layers. */
  const layers = (render: (m: FinanceMonth) => ReactNode) => (
    <div className="month-layers">
      {months.map((m) => (
        <div key={m.key} aria-hidden={m !== month}>
          {render(m)}
        </div>
      ))}
    </div>
  );

  return (
    <AppPage
      page="finances"
      title="Finances"
      actions={
        <nav className="month-nav" aria-label="Mois">
          {step(months[index - 1], "left", "Mois précédent")}
          <strong aria-live="polite">{month.name}</strong>
          {step(months[index + 1], "right", "Mois suivant")}
        </nav>
      }
    >
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <div className="tiles finances">
        <LivingTile month={month} today={today} />
        <section className="tile size-wide color-text">
          <h2>L'année</h2>
          <Year months={months} current={month} />
          <ul className="legend">
            {PARTS.map((p) => (
              <li key={p.id} className={`money-${p.id}`}>
                <span className="dot" />
                {p.name}
              </li>
            ))}
          </ul>
        </section>
        <section className="tile size-wide color-text">
          <h2>
            À payer <span>{leftToPay(month)}</span>
          </h2>
          {layers((m) => (
            <ToPay month={m} onTick={tick} />
          ))}
        </section>
        <section className="tile size-wide color-text">
          <h2>
            Où va l'argent <span className="amount">{chf(incomeOf(month))} qui rentrent</span>
          </h2>
          {layers((m) => (
            <Breakdown month={m} />
          ))}
        </section>
        <Debts months={months} />
        <Savings months={months} />
        <section className="tile size-small color-blue">
          <h2>Bilan du mois</h2>
          <Review data={data} month={month} onOpen={() => setReviewing(true)} />
        </section>
      </div>
      <p className="under-links">
        {data.planFile && <NoteLink path={data.planFile}>Ouvrir le plan dans Obsidian</NoteLink>}
        {data.canReview && data.reviewFile && <NoteLink path={data.reviewFile}>Ouvrir le budget dans Obsidian</NoteLink>}
      </p>
      {reviewing && (
        <ReviewForm
          month={month}
          review={reviews.find((r) => r.key === month.key) ?? null}
          onSave={(body) => change("/review", body)}
          onClose={() => setReviewing(false)}
        />
      )}
    </AppPage>
  );
}

function leftToPay(month: FinanceMonth): string {
  const open = month.items.filter((i) => !i.done && i.amount !== null);
  return open.length ? `encore ${chf(total(open))}` : "tout est réglé";
}

function LivingTile({ month, today }: { month: FinanceMonth; today: string }) {
  const living = livingOf(month);
  const left = daysBetween(today, month.end) + 1;
  const when =
    today < month.start ? `dès le ${longDay(month.start)}` : today > month.end ? "mois terminé" : `encore ${plural(left, "jour")}`;
  return (
    <section className="tile hero">
      <Shadow />
      <h2>
        Pour vivre <span>{when}</span>
      </h2>
      <p className="money-figure amount">
        {living === null ? "?" : chf(living)}
        <small>CHF</small>
      </p>
      <p>
        Prévu du {longDay(month.start)} au {longDay(month.end)}
      </p>
    </section>
  );
}

/** One column per month. Its height is what comes in, its parts where it goes. */
function Year({ months, current }: { months: FinanceMonth[]; current: FinanceMonth }) {
  const highest = Math.max(...months.map(incomeOf));
  return (
    <div className="year">
      {months.map((m) => {
        const parts = partsOf(m);
        const start = parseDate(m.start);
        return (
          <a
            key={m.key}
            href={monthLink(m)}
            aria-current={m === current ? "true" : undefined}
            aria-label={`${m.name} : ${parts.map((p) => `${p.name} ${chf(p.amount)}`).join(", ")}`}
          >
            <span className="plot">
              <span className="stack" style={{ height: `${(incomeOf(m) / highest) * 100}%` }}>
                {parts.map((p) => (
                  <i key={p.id} className={`money-${p.id}`} style={{ flexGrow: p.amount }} />
                ))}
              </span>
            </span>
            <span className="label">
              <span className="long">{start.toLocaleDateString("fr-CH", { month: "short" })}</span>
              <span className="short">{m.name.charAt(0)}</span>
            </span>
            <span className="tip">
              <strong>{m.name}</strong>
              {parts.map((p) => (
                <span key={p.id} className={`tip-line money-${p.id}`}>
                  <span className="dot" />
                  {p.name}
                  <span className="amount">{chf(p.amount)}</span>
                </span>
              ))}
            </span>
          </a>
        );
      })}
    </div>
  );
}

function ToPay({ month, onTick }: { month: FinanceMonth; onTick: (item: FinanceItem) => void }) {
  if (!month.items.length) return <p className="muted">Rien à cocher ce mois.</p>;
  return (
    <ul className="tasks to-pay">
      {month.items.map((item) => {
        const [name, detail] = splitLabel(item.label);
        const small = [item.due, detail].filter(Boolean).join(" · ");
        return (
          <li key={item.id} className={item.done ? "done" : ""}>
            <label>
              <input type="checkbox" checked={item.done} onChange={() => onTick(item)} />
              <span>
                {name}
                {small && <small>{small}</small>}
              </span>
              {item.amount !== null && <span className="amount">{chf(item.amount)}</span>}
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function Breakdown({ month }: { month: FinanceMonth }) {
  const parts = partsOf(month);
  return (
    <>
      <div className="split" aria-hidden="true">
        {parts.map((p) => (
          <i key={p.id} className={`money-${p.id}`} style={{ flexGrow: p.amount }} />
        ))}
      </div>
      <div className="money-lines">
        {parts.map((p) => {
          const lines = month.expenses.filter((e) => e.kind === p.id && e.amount > 0);
          return (
            <div key={p.id} className={`money-${p.id}`}>
              <h3>
                <span className="dot" />
                {p.name}
                <span className="amount">{chf(p.amount)}</span>
              </h3>
              {(p.id === "charge" || p.id === "repaid") && (
                <p>
                  {lines.map((l, i) => (
                    <span key={i}>
                      {i > 0 && " · "}
                      {splitLabel(l.label)[0]} <span className="amount">{chf(l.amount)}</span>
                    </span>
                  ))}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Debts({ months }: { months: FinanceMonth[] }) {
  const debts = debtsOf(months);
  const amount = total(debts);
  const paid = total(debts.map((d) => ({ amount: d.paid })));
  return (
    <section className="tile size-wide color-pink">
      <h2>
        Remboursements{" "}
        {debts.length > 0 && (
          <span className="amount">
            {chf(paid)} sur {chf(amount)}
          </span>
        )}
      </h2>
      {!debts.length && <p className="muted">Aucune dette dans le plan.</p>}
      <ul className="debts">
        {debts.map((d) => (
          <li key={d.person} className="money-repaid">
            <p className="gauge-line">
              <span>
                {d.person} <small className="muted">{d.paid >= d.amount ? "soldé" : `fini en ${d.settled.toLowerCase()}`}</small>
              </span>
              <span className="amount">{chf(d.amount - d.paid)}</span>
            </p>
            <div className="money-gauge" role="img" aria-label={`${chf(d.paid)} remboursés sur ${chf(d.amount)}`}>
              <i style={{ width: `${(d.paid / d.amount) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Savings({ months }: { months: FinanceMonth[] }) {
  const { planned, done, next } = savingsOf(months);
  return (
    <section className="tile size-small color-accent">
      <h2>Mis de côté</h2>
      <p className="figure amount">{chf(done)}</p>
      <p className="muted">versés, sur {chf(planned)} prévus</p>
      {next && (
        <p className="bottom">
          Prochain virement
          <small className="muted">
            {chf(next.amount!)}, {next.month.toLowerCase()}
          </small>
        </p>
      )}
    </section>
  );
}

function Review({ data, month, onOpen }: { data: FinancesData; month: FinanceMonth; onOpen: () => void }) {
  if (!data.canReview) return <p className="muted">La note du suivi mensuel n'est pas configurée.</p>;
  const review = data.reviews.find((r) => r.key === month.key);
  const missing = missingReview(data.months, data.reviews, data.today);
  if (month.start > data.today) return <p className="muted">{month.name} n'a pas commencé.</p>;
  return (
    <>
      {review ? (
        <>
          <p className="figure amount">{chf(review.spent)}</p>
          <p className="muted">dépensés, {gapText(review.spent - plannedSpending(month))}</p>
          {review.comment && <p>{review.comment}</p>}
        </>
      ) : (
        <p className="muted">
          {month.end < data.today ? "Pas encore fait." : `À faire le ${longDay(month.end)}, avant le prochain salaire.`}
        </p>
      )}
      {missing && missing !== month && (
        <a className="more" href={monthLink(missing)}>
          Il manque {missing.name.toLowerCase()}
        </a>
      )}
      <button className="button bottom" onClick={onOpen}>
        {review ? "Corriger" : "Faire le bilan"}
      </button>
    </>
  );
}
