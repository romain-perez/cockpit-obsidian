// Finances: amounts and totals shared by the server and the interface. Pure functions.

/** Where money goes. "charge": every month; "bill": now and then; "saved": put aside; "repaid": debts. */
export type FinanceKind = "charge" | "bill" | "saved" | "repaid";

export interface FinanceLine {
  label: string;
  amount: number; // CHF, always positive
}

export interface FinanceExpense extends FinanceLine {
  kind: FinanceKind;
}

/** A line to tick in the plan. */
export interface FinanceItem {
  id: string;
  label: string;
  /** Null: free text, without an amount to pay from the budget of the month. */
  amount: number | null;
  kind: Exclude<FinanceKind, "charge"> | "other";
  due: string | null; // as written: "~06.01", "décembre"
  dueDate: string | null; // YYYY-MM-DD, when it can be read
  person: string | null; // who is paid back
  done: boolean;
}

/** From one salary to the next. */
export interface FinanceMonth {
  key: string; // YYYY-MM, month of its first day
  name: string; // "Janvier 2027"
  start: string;
  end: string;
  note: string | null;
  incomes: FinanceLine[];
  expenses: FinanceExpense[];
  items: FinanceItem[];
}

/** What really happened, written once a month. */
export interface FinanceReview {
  key: string;
  income: number;
  spent: number;
  saved: number;
  comment: string;
}

export const MAX_COMMENT = 200;
const MAX_AMOUNT = 1_000_000;

export const cents = (value: number): number => Math.round(value * 100) / 100;
export const total = (lines: readonly { amount: number | null }[]): number => cents(lines.reduce((sum, l) => sum + (l.amount ?? 0), 0));

/** 1234.55 → "1'234.55", -12.5 → "−12.50" */
export function chf(value: number): string {
  const [whole, decimals] = Math.abs(cents(value)).toFixed(2).split(".");
  return `${cents(value) < 0 ? "−" : ""}${whole.replace(/\B(?=(\d{3})+$)/g, "'")}.${decimals}`;
}

/** "1'234.55", "−12,50", "20" → a number; null when it is not an amount. */
export function parseAmount(text: string): number | null {
  const plain = text
    .replace(/[\s'’\u00a0\u202f]/g, "")
    .replace(/^[−–]/, "-")
    .replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(plain)) return null;
  const value = Number(plain);
  return Math.abs(value) <= MAX_AMOUNT ? value : null;
}

export const incomeOf = (month: FinanceMonth): number => total(month.incomes);
export const spentOn = (month: FinanceMonth, kind: FinanceKind): number => total(month.expenses.filter((e) => e.kind === kind));
/** Everything that leaves, except what is put aside. */
export const plannedSpending = (month: FinanceMonth): number =>
  cents(spentOn(month, "charge") + spentOn(month, "bill") + spentOn(month, "repaid"));
export const freeOf = (month: FinanceMonth): number => cents(incomeOf(month) - total(month.expenses));

/** Budget for daily life: the charge named so in the plan. */
export const livingOf = (month: FinanceMonth): number | null =>
  month.expenses.find((e) => e.kind === "charge" && /^vie courante/i.test(e.label))?.amount ?? null;

/** Month of a day; the closest one when the plan does not cover it. */
export function monthAt(months: readonly FinanceMonth[], day: string): FinanceMonth | null {
  return months.find((m) => day <= m.end) ?? months.at(-1) ?? null;
}

/** Next thing to pay in a month: the first date among what is not ticked, then the order of the plan. */
export function nextItem(month: FinanceMonth): FinanceItem | null {
  const open = month.items.filter((i) => !i.done && i.amount !== null);
  const dated = open.filter((i) => i.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  return dated[0] ?? open[0] ?? null;
}

/** "Facture (en retard) (30.12)" → ["Facture", "en retard · 30.12"] */
export function splitLabel(label: string): [string, string | null] {
  const details: string[] = [];
  let name = label;
  for (let match; (match = /^(.+?)\s+\(([^()]*)\)$/.exec(name)); name = match[1]) details.unshift(match[2]);
  return [name, details.join(" · ") || null];
}
