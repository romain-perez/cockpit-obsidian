// Review of a month: what really happened, compared with the plan. Written once a month.
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  chf,
  incomeOf,
  MAX_COMMENT,
  parseAmount,
  plannedSpending,
  spentOn,
  type FinanceMonth,
  type FinanceReview,
} from "../../../shared/finances.ts";

interface Props {
  month: FinanceMonth;
  review: FinanceReview | null;
  /** Resolves to what went wrong, or null. */
  onSave: (body: unknown) => Promise<string | null>;
  onClose: () => void;
}

/** "−5.99" → "5.99 de moins que prévu" */
export function gapText(gap: number): string {
  if (Math.abs(gap) < 0.005) return "exactement comme prévu";
  return `${chf(Math.abs(gap))} de ${gap < 0 ? "moins" : "plus"} que prévu`;
}

export function ReviewForm({ month, review, onSave, onClose }: Props) {
  const planned = plannedSpending(month);
  const [form, setForm] = useState({
    income: chf(review?.income ?? incomeOf(month)),
    spent: chf(review?.spent ?? planned),
    saved: chf(review?.saved ?? spentOn(month, "saved")),
    comment: review?.comment ?? "",
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const spent = parseAmount(form.spent);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const failed = await onSave({ key: month.key, ...form });
    setSaving(false);
    if (failed) setProblem(failed);
    else dialog.current?.close();
  };
  const field = (id: "income" | "spent" | "saved", label: string) => (
    <label>
      {label}
      <input
        required
        inputMode="decimal"
        autoComplete="off"
        value={form[id]}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setForm({ ...form, [id]: e.target.value });
          setProblem(null);
        }}
      />
    </label>
  );

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-label={`Bilan de ${month.name}`}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <form onSubmit={submit}>
        <h2>Bilan de {month.name.toLowerCase()}</h2>
        <p className="muted">Les montants du plan sont déjà remplis : corrige seulement ce qui a changé.</p>
        <div className="fields">
          {field("income", "Rentré")}
          {field("spent", "Dépensé")}
          {field("saved", "Mis de côté")}
        </div>
        <p aria-live="polite">{spent === null ? "Dépensé : montant à corriger" : `Dépensé : ${gapText(spent - planned)}`}</p>
        <label>
          Commentaire
          <input maxLength={MAX_COMMENT} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
        </label>
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
        <div className="buttons end">
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            Fermer
          </button>
          <button className="button action" disabled={saving}>
            Enregistrer
          </button>
        </div>
      </form>
    </dialog>
  );
}
