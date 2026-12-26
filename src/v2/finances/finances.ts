// Pure logic of the finances page. Tested.
import { cents, freeOf, spentOn, total, type FinanceKind, type FinanceMonth, type FinanceReview } from "../../../shared/finances.ts";

export type Part = FinanceKind | "free";
export const PARTS: readonly { id: Part; name: string }[] = [
  { id: "charge", name: "Charges du mois" },
  { id: "bill", name: "Factures" },
  { id: "saved", name: "Mis de côté" },
  { id: "repaid", name: "Remboursements" },
  { id: "free", name: "Libre" },
];

/** What the money of a month becomes, without the empty parts. */
export const partsOf = (month: FinanceMonth): { id: Part; name: string; amount: number }[] =>
  PARTS.map((p) => ({ ...p, amount: p.id === "free" ? Math.max(0, freeOf(month)) : spentOn(month, p.id) })).filter((p) => p.amount > 0);

/** "Facture (en retard) (30.12)" → ["Facture", "en retard · 30.12"] */
export function splitLabel(label: string): [string, string | null] {
  const details: string[] = [];
  let name = label;
  for (let match; (match = /^(.+?)\s+\(([^()]*)\)$/.exec(name)); name = match[1]) details.unshift(match[2]);
  return [name, details.join(" · ") || null];
}

export interface Debt {
  person: string;
  amount: number;
  paid: number;
  /** Month of the last payment in the plan. */
  settled: string;
}

/** Debts, as the sum of the payments planned; paid: those ticked. */
export function debtsOf(months: readonly FinanceMonth[]): Debt[] {
  const debts = new Map<string, Debt>();
  for (const month of months)
    for (const item of month.items) {
      if (item.kind !== "repaid" || !item.person) continue;
      const debt = debts.get(item.person) ?? { person: item.person, amount: 0, paid: 0, settled: "" };
      debt.amount = cents(debt.amount + (item.amount ?? 0));
      if (item.done) debt.paid = cents(debt.paid + (item.amount ?? 0));
      debt.settled = month.name;
      debts.set(item.person, debt);
    }
  return [...debts.values()];
}

/** Transfers to the savings: ticked and planned, and the next one. */
export function savingsOf(months: readonly FinanceMonth[]) {
  const all = months.flatMap((m) => m.items.filter((i) => i.kind === "saved").map((i) => ({ ...i, month: m.name })));
  return { planned: total(all), done: total(all.filter((i) => i.done)), next: all.find((i) => !i.done) ?? null };
}

/** First month that is over without its review. */
export const missingReview = (months: readonly FinanceMonth[], reviews: readonly FinanceReview[], today: string): FinanceMonth | null =>
  months.find((m) => m.end < today && !reviews.some((r) => r.key === m.key)) ?? null;
