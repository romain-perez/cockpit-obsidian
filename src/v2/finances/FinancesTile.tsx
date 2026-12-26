// Home tile: a card to turn over. The amounts are asked for when it turns, and forgotten when it turns back.
import { useEffect, useRef, useState } from "react";
import { chf } from "../../../shared/finances.ts";
import type { FinancesSummary } from "../../../shared/types.ts";
import { forcedDate } from "../../api.ts";
import { host } from "../../host.ts";
import { dayOfMonth, parseDate } from "../../utils.ts";
import { Shadow } from "../Shadow.tsx";
import { splitLabel } from "./finances.ts";

const OPEN_MS = 8000;
const TURN_MS = 450; // as in styles.css

export function FinancesTile() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<FinancesSummary | null>(null);
  /** Number of the last turn: a late answer must not put the amounts back on a closed card. */
  const turn = useRef(0);

  useEffect(() => {
    if (!open) {
      const timer = setTimeout(() => setData(null), TURN_MS);
      return () => clearTimeout(timer);
    }
    const close = () => setOpen(false);
    const onHidden = () => document.visibilityState === "hidden" && close();
    const timer = setTimeout(close, OPEN_MS);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [open]);

  const flip = async () => {
    const mine = ++turn.current;
    if (open) return setOpen(false);
    let answer: FinancesSummary;
    try {
      const response = await host().fetch(`/api/finances/summary${forcedDate ? `?date=${forcedDate}` : ""}`);
      answer = response.ok ? await response.json() : { problem: "Finances illisibles", month: null };
    } catch {
      answer = { problem: "Le Cockpit ne répond pas", month: null };
    }
    if (mine !== turn.current) return;
    setData(answer);
    setOpen(true);
  };

  const month = data?.month;
  return (
    <button className="flip tile-part" aria-expanded={open} aria-label={open ? undefined : "Montrer les montants"} onClick={flip}>
      <span className="flip-card">
        <span className="flip-front" aria-hidden={open}>
          <Shadow />
          <span>Retourner la carte</span>
        </span>
        <span className="flip-back">
          {month ? (
            <>
              {month.living !== null && (
                <>
                  <span className="figure amount">{chf(month.living)}</span>
                  <small>
                    pour vivre jusqu'au {dayOfMonth(month.end)} {parseDate(month.end).toLocaleDateString("fr-CH", { month: "long" })}
                  </small>
                </>
              )}
              <small>
                {month.next ? (
                  <>
                    <span className="amount">{chf(month.next.amount)}</span> à payer : {splitLabel(month.next.label)[0]}
                  </>
                ) : (
                  "Tout est payé"
                )}
              </small>
            </>
          ) : (
            data && <small>{data.problem}</small>
          )}
        </span>
      </span>
    </button>
  );
}
