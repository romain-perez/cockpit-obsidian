// Text of the two finance notes. Pure: tested.
//
// The plan, one section per month, from one salary to the next:
//   ### Janvier 2027 · 25.01 → 24.02.2027
//   *A sentence about this month.*
//   | ➕ Salaire (25.01) | 1'000.00 |
//   | ➖ Vie courante | −300.00 |                       a charge, unless it is one of these:
//   | ➖ Mis de côté dans … | −400.00 |                 money put aside
//   | ➖ Remboursement : Camille | −50.00 |             a debt
//   - [ ] Impôt : 120.00 (30.01)                        a bill (the row of the table with the same name)
//   - [ ] Virer 400.00 dans …  /  - [ ] Rembourser Camille : 50.00 (reste 100.00)
//
// The reviews, a table: | Mois | Revenus | Dépensé | Mis de côté | Écart vs prévu | Commentaire |
import { addDays, daysBetween } from "../../core/dates.ts";
import { stableNumber } from "../../core/hash.ts";
import { chf, cents, MAX_COMMENT, parseAmount, type FinanceItem, type FinanceMonth, type FinanceReview } from "../../../shared/finances.ts";

const HEADING = /^###\s+(.+?)\s*·\s*(\d{2})\.(\d{2})(?:\.(\d{4}))?\s*→\s*(\d{2})\.(\d{2})\.(\d{4})\s*$/;
const ROW = /^\|\s*(➕|➖)\s*(.+?)\s*\|\s*([^|]+?)\s*\|\s*$/;
const ITEM = /^(\s*[-*]\s+\[)([ xX])(\]\s+)(.+?)\s*$/;
const AMOUNT = "([\\d'’]+\\.\\d{2})";
const REPAY = new RegExp(`^Rembourser (.+?) : ${AMOUNT}(?=\\s|$)`);
const SAVE = new RegExp(`^Virer ${AMOUNT}(?=\\s|$)`);
const BILL = new RegExp(`^(.+?) : ${AMOUNT}(?:\\s+\\((.+)\\))?$`);

type LocatedItem = FinanceItem & { line: number; text: string };
type LocatedMonth = Omit<FinanceMonth, "items"> & { items: LocatedItem[] };

/** "~06.01" → the closest such day after the start of the month (bills may be a little older than it). */
function dueDateOf(due: string, start: string): string | null {
  const match = /(\d{2})\.(\d{2})(?!\d)/.exec(due);
  if (!match) return null;
  const [day, month] = [Number(match[1]), Number(match[2])];
  if (!day || day > 31 || !month || month > 12) return null;
  const year = Number(start.slice(0, 4));
  const middle = addDays(start, 15);
  return [year - 1, year, year + 1]
    .map((y) => `${y}-${match[2]}-${match[1]}`)
    .sort((a, b) => Math.abs(daysBetween(middle, a)) - Math.abs(daysBetween(middle, b)))[0];
}

function readItem(text: string, done: boolean, month: LocatedMonth, line: number): LocatedItem {
  const plain = text.replaceAll("**", "");
  const id = stableNumber(`${month.key}|${plain}|${month.items.filter((i) => i.text === plain).length}`).toString(36);
  const base = { id, done, line, text: plain, due: null, dueDate: null, person: null };
  const repay = REPAY.exec(plain);
  if (repay) return { ...base, label: `Rembourser ${repay[1]}`, person: repay[1], amount: parseAmount(repay[2]), kind: "repaid" };
  const save = SAVE.exec(plain);
  if (save) return { ...base, label: plain.replace(save[1], "").replace(/\s+/g, " "), amount: parseAmount(save[1]), kind: "saved" };
  const bill = BILL.exec(plain);
  if (bill) {
    const due = bill[3] ?? null;
    return { ...base, label: bill[1], amount: parseAmount(bill[2]), kind: "bill", due, dueDate: due && dueDateOf(due, month.start) };
  }
  return { ...base, label: plain, amount: null, kind: "other" };
}

function locate(text: string): LocatedMonth[] {
  const months: LocatedMonth[] = [];
  let month: LocatedMonth | null = null;
  text.split("\n").forEach((content, line) => {
    if (/^#{1,3}\s/.test(content)) {
      const h = HEADING.exec(content.trimEnd());
      month = null;
      if (!h) return;
      const end = `${h[7]}-${h[6]}-${h[5]}`;
      const startYear = h[4] ?? String(Number(h[7]) - (h[3] > h[6] ? 1 : 0));
      const start = `${startYear}-${h[3]}-${h[2]}`;
      month = { key: start.slice(0, 7), name: h[1], start, end, note: null, incomes: [], expenses: [], items: [] };
      if (start <= end && !months.some((m) => m.key === month!.key)) months.push(month);
      return;
    }
    if (!month) return;
    const row = ROW.exec(content);
    if (row) {
      const amount = parseAmount(row[3].replaceAll("*", ""));
      if (amount === null) return;
      const line = { label: row[2], amount: Math.abs(amount) };
      if (row[1] === "➕") month.incomes.push(line);
      else {
        const repaid = /^Remboursement : (.+)$/.exec(line.label);
        if (repaid) month.expenses.push({ label: repaid[1], amount: line.amount, kind: "repaid" });
        else month.expenses.push({ ...line, kind: /^Mis de côté dans /.test(line.label) ? "saved" : "charge" });
      }
      return;
    }
    const item = ITEM.exec(content);
    if (item) month.items.push(readItem(item[4], item[2] !== " ", month, line));
    else if (!month.note && /^\*[^*].*\*$/.test(content.trim())) month.note = content.trim().slice(1, -1).replaceAll("**", "");
  });
  // A charge that is also to be ticked, with the same amount, is a bill
  for (const m of months)
    for (const e of m.expenses)
      if (e.kind === "charge" && m.items.some((i) => i.kind === "bill" && i.amount === e.amount && e.label.startsWith(i.label)))
        e.kind = "bill";
  return months.sort((a, b) => a.start.localeCompare(b.start));
}

export const parsePlan = (text: string): FinanceMonth[] =>
  locate(text).map((m) => ({ ...m, items: m.items.map(({ line: _line, text: _text, ...item }) => item) }));

/** Ticks or unticks a line, nothing else. Null: this line is not in the note any more. */
export function tickItem(text: string, id: string, done: boolean): string | null {
  const item = locate(text)
    .flatMap((m) => m.items)
    .find((i) => i.id === id);
  if (!item) return null;
  const lines = text.split("\n");
  lines[item.line] = lines[item.line].replace(ITEM, (_all, before, _mark, after, rest) => `${before}${done ? "x" : " "}${after}${rest}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------- reviews

const REVIEW_HEADER = /^\|\s*Mois\s*\|\s*Revenus\s*\|\s*Dépensé\s*\|\s*Mis de côté\s*\|\s*Écart[^|]*\|\s*Commentaire\s*\|\s*$/;
const REVIEW_ROW = /^\|\s*(\d{4}-\d{2})\s*\|(.*)\|\s*$/;

/** Rows of the first review table: [first line, line after the last one], or null. */
function reviewTable(lines: string[]): [number, number] | null {
  const header = lines.findIndex((l) => REVIEW_HEADER.test(l));
  if (header < 0 || !/^\|[\s:|-]+\|\s*$/.test(lines[header + 1] ?? "")) return null;
  let end = header + 2;
  while (lines[end]?.startsWith("|")) end++;
  return [header + 2, end];
}

/** Months filled in; an empty row is a month still to do. */
export function parseReviews(text: string): FinanceReview[] {
  const lines = text.split("\n");
  const table = reviewTable(lines);
  if (!table) return [];
  return lines.slice(...table).flatMap((line) => {
    const row = REVIEW_ROW.exec(line);
    if (!row) return [];
    const cells = row[2].split("|").map((c) => c.trim());
    const [income, spent, saved] = cells.map(parseAmount);
    if (income == null || spent == null) return [];
    return [{ key: row[1], income, spent, saved: saved ?? 0, comment: cells[4] ?? "" }];
  });
}

/** Writes the row of a month, in its place. Null: no table for it in the note. */
export function writeReview(text: string, review: FinanceReview, planned: number): string | null {
  const lines = text.split("\n");
  const table = reviewTable(lines);
  if (!table) return null;
  const { key, income, spent, saved, comment } = review;
  const row = `| ${[key, chf(income), chf(spent), chf(saved), chf(cents(spent - planned)), comment].join(" | ")} |`;
  const [first, end] = table;
  const keys = lines.slice(first, end).map((l) => REVIEW_ROW.exec(l)?.[1] ?? "");
  const same = keys.indexOf(key);
  if (same >= 0) lines[first + same] = row;
  else {
    const next = keys.findIndex((k) => k > key);
    lines.splice(next < 0 ? end : first + next, 0, row);
  }
  return lines.join("\n");
}

/** Fields of the form, or what is wrong with them. */
export function checkReview(raw: Record<string, unknown>): { review: FinanceReview } | { error: string } {
  const amount = (value: unknown) => (typeof value === "string" ? parseAmount(value) : null);
  const [income, spent, saved] = [amount(raw.income), amount(raw.spent), amount(raw.saved)];
  if (income === null || spent === null || saved === null || income < 0 || spent < 0 || saved < 0)
    return { error: "Montant invalide (exemple : 1234.55)." };
  const comment =
    typeof raw.comment === "string" ? raw.comment.replace(/\s+/g, " ").replaceAll("|", "/").trim().slice(0, MAX_COMMENT).trim() : "";
  return { review: { key: String(raw.key), income, spent, saved, comment } };
}
