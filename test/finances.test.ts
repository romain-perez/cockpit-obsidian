// Finances: reading the plan, ticking a line, monthly reviews, routes. Every amount here is invented.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { HttpError, sendText } from "../server/core/http.ts";
import { ModuleRegistry } from "../server/core/registry.ts";
import { financesModule } from "../server/modules/finances/index.ts";
import { checkReview, parsePlan, parseReviews, tickItem, writeReview } from "../server/modules/finances/plan.ts";
import { chf, freeOf, incomeOf, livingOf, monthAt, nextItem, parseAmount, plannedSpending, spentOn } from "../shared/finances.ts";
import type { FinancesData, FinancesSummary } from "../shared/types.ts";
import { splitLabel } from "../shared/finances.ts";
import { debtsOf, missingReview, partsOf, savingsOf } from "../src/v2/finances/finances.ts";
import { createTestVault } from "./helpers.ts";

const PLAN = `# Plan

## Vue d'ensemble

| Mois | Rentre |
|---|---|
| Décembre | 1'000.00 |

### Décembre 2030 · 20.12.2030 → 24.01.2031

*Un mois **court**.*

| | CHF |
|---|---|
| ➕ Salaire | 1'000.00 |
| ➖ Loyer (~04.01) | −500.00 |
| ➖ Vie courante jusqu'au salaire | −300.00 |
| ➖ Facture B (en retard) (30.12) | −80.00 |
| ➖ Facture A (~06.01) | −120.00 |
| **Reste** | **0.00** |

- [ ] Facture B (en retard) : 80.00 (30.12)
- [ ] Facture A : 120.00 (~06.01)
- [ ] Garage 1'000 : 500 de l'épargne. Ne sort pas du budget.

### Janvier 2031 · 25.01 → 24.02.2031

|                                   | CHF      |
| --------------------------------- | -------- |
| ➕ Salaire                         | 1'000.00 |
| ➕ Prime                           | 200.50   |
| ➖ Vie courante                    | −300.00  |
| ➖ Mis de côté dans l'épargne      | −400.00  |
| ➖ Remboursement : Camille         | −150.00  |
| ➖ Remboursement : Alex, ancien prêt | −50.00 |

- [x] Virer 400.00 dans l'épargne le jour du salaire
- [X] Rembourser Camille : 150.00 → **soldé** ✅
- [ ] Rembourser Alex, ancien prêt : 50.00 (reste 50.00)

### Février 2031 · 25.02 → 24.03.2031

| ➕ Salaire | 1'000.00 |
| ➖ Remboursement : Alex, ancien prêt | −50.00 |

- [ ] Rembourser Alex, ancien prêt : 50.00 → **soldé** ✅

## Hypothèses

- [ ] Hors des mois : 10.00
`;
const BUDGET = `# Budget

| Mois | Autre |
|---|---|
| 2031-01 | x |

## Suivi mensuel

| Mois | Revenus | Dépensé | Mis de côté | Écart vs prévu | Commentaire |
|---|---|---|---|---|---|
| 2031-01 | | | | | |
| 2031-03 | | | | | |

La suite.
`;

test("finances: amounts", () => {
  assert.deepEqual([1234.55, -12.5, 0, 1234567.891, -0.001].map(chf), ["1'234.55", "−12.50", "0.00", "1'234'567.89", "0.00"]);
  assert.deepEqual(["1'234.55", "−12,50", " 20 ", "1 000.5", "", "12.345", "abc", "1e9", "99999999"].map(parseAmount), [
    1234.55,
    -12.5,
    20,
    1000.5,
    null,
    null,
    null,
    null,
    null,
  ]);
});

test("finances: the plan is read month by month", () => {
  const months = parsePlan(PLAN);
  assert.deepEqual(
    months.map((m) => [m.key, m.name, m.start, m.end]),
    [
      ["2030-12", "Décembre 2030", "2030-12-20", "2031-01-24"],
      ["2031-01", "Janvier 2031", "2031-01-25", "2031-02-24"],
      ["2031-02", "Février 2031", "2031-02-25", "2031-03-24"],
    ],
  );
  const [december, january] = months;
  assert.equal(december.note, "Un mois court.");
  assert.deepEqual([incomeOf(december), livingOf(december), freeOf(december), plannedSpending(december)], [1000, 300, 0, 1000]);
  assert.deepEqual([spentOn(december, "charge"), spentOn(december, "bill")], [800, 200]);
  assert.deepEqual([spentOn(january, "saved"), spentOn(january, "repaid"), freeOf(january)], [400, 200, 300.5]);
  assert.deepEqual(
    december.items.map((i) => [i.label, i.amount, i.kind, i.dueDate]),
    [
      ["Facture B (en retard)", 80, "bill", "2030-12-30"],
      ["Facture A", 120, "bill", "2031-01-06"],
      ["Garage 1'000 : 500 de l'épargne. Ne sort pas du budget.", null, "other", null],
    ],
  );
  assert.equal(nextItem(december)!.label, "Facture B (en retard)");
  assert.deepEqual(
    january.items.map((i) => i.done),
    [true, true, false],
  );
  assert.deepEqual(
    ["2030-01-01", "2031-01-24", "2031-01-25", "2040-01-01"].map((d) => monthAt(months, d)!.key),
    ["2030-12", "2030-12", "2031-01", "2031-02"],
  );
  assert.equal(monthAt([], "2031-01-01"), null);
});

test("finances: ticking changes one character and can be undone", () => {
  const { id } = parsePlan(PLAN)[0].items[1];
  const ticked = tickItem(PLAN, id, true)!;
  assert.equal(ticked, PLAN.replace("- [ ] Facture A", "- [x] Facture A"));
  assert.equal(parsePlan(ticked)[0].items[1].id, id);
  assert.equal(tickItem(ticked, id, false), PLAN);
  assert.equal(tickItem(PLAN, "nope", true), null);
  // The same line twice in a month: two different ids
  const twice = PLAN.replace("- [ ] Facture A : 120.00 (~06.01)", "- [ ] Facture A : 120.00 (~06.01)\n- [ ] Facture A : 120.00 (~06.01)");
  const ids = parsePlan(twice)[0].items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("finances: debts, savings and parts come from the ticked lines", () => {
  const months = parsePlan(PLAN);
  assert.deepEqual(debtsOf(months), [
    { person: "Camille", amount: 150, paid: 150, settled: "Janvier 2031" },
    { person: "Alex, ancien prêt", amount: 100, paid: 0, settled: "Février 2031" },
  ]);
  const { planned, done, next } = savingsOf(months);
  assert.deepEqual([planned, done, next], [400, 400, null]);
  assert.deepEqual(
    partsOf(months[1]).map((p) => [p.id, p.amount]),
    [
      ["charge", 300],
      ["saved", 400],
      ["repaid", 200],
      ["free", 300.5],
    ],
  );
  assert.deepEqual(splitLabel("Facture B (en retard)"), ["Facture B", "en retard"]);
  assert.deepEqual(splitLabel("Facture B (en retard) (30.12)"), ["Facture B", "en retard · 30.12"]);
  assert.deepEqual(splitLabel("Loyer"), ["Loyer", null]);
});

test("finances: monthly reviews, in the right table and in order", () => {
  assert.deepEqual(parseReviews(BUDGET), []); // empty rows: still to do
  const review = { key: "2031-01", income: 1200.5, spent: 480, saved: 400, comment: "ok" };
  const first = writeReview(BUDGET, review, 500)!;
  assert.equal(first, BUDGET.replace("| 2031-01 | | | | | |", "| 2031-01 | 1'200.50 | 480.00 | 400.00 | −20.00 | ok |"));
  assert.deepEqual(parseReviews(first), [review]);
  const rows = (text: string) => text.match(/^\| 20\d\d-\d\d(?= \| .*\| .*\| .*\|)/gm);
  assert.deepEqual(rows(writeReview(first, { ...review, key: "2031-02" }, 0)!), ["| 2031-01", "| 2031-02", "| 2031-03"]);
  assert.deepEqual(rows(writeReview(first, { ...review, key: "2030-12" }, 0)!), ["| 2030-12", "| 2031-01", "| 2031-03"]);
  assert.match(writeReview(first, { ...review, key: "2031-04" }, 0)!, /\| 2031-03 .*\n\| 2031-04 .*\n\nLa suite\./);
  assert.equal(writeReview("# rien", review, 0), null);
  const months = parsePlan(PLAN);
  assert.equal(missingReview(months, [], "2031-01-24"), null);
  assert.equal(missingReview(months, [], "2031-01-25")!.key, "2030-12");
  assert.equal(missingReview(months, [{ ...review, key: "2030-12" }], "2031-02-25")!.key, "2031-01");

  const checked = checkReview({ key: "2031-01", income: "1'200,50", spent: "480", saved: "0", comment: " a | b\nc " });
  assert.deepEqual(checked, { review: { key: "2031-01", income: 1200.5, spent: 480, saved: 0, comment: "a / b c" } });
  for (const spent of ["", "-5", "beaucoup", 12]) assert.ok("error" in checkReview({ key: "2031-01", income: "1", spent, saved: "0" }));
});

test("finances: routes", async () => {
  const vault = createTestVault({ finances: { planFile: "Plan.md", reviewFile: "Budget.md" } });
  const registry = new ModuleRegistry([financesModule]);
  const server = createServer(async (req, res) => {
    try {
      if (!(await registry.handle(new URL(req.url ?? "/", "http://localhost"), req, res))) sendText(res, 404);
    } catch (e) {
      sendText(res, e instanceof HttpError ? e.status : 500, (e as Error).message);
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/finances`;
  const get = async <T>(route: string) => (await (await fetch(base + route)).json()) as T;
  const send = (route: string, body: unknown) =>
    fetch(base + route, { method: "POST", headers: { origin: "http://localhost:4321" }, body: JSON.stringify(body) });

  assert.match((await get<FinancesData>("")).problem!, /introuvable/);
  assert.equal((await send("/tick", { id: "x", done: true })).status, 404);
  const plan = vault.write("Plan.md", PLAN);
  const budget = vault.write("Budget.md", BUDGET);

  const summary = await get<FinancesSummary>("/summary?date=2030-12-26");
  assert.deepEqual(summary.month, {
    name: "Décembre 2030",
    end: "2031-01-24",
    living: 300,
    next: { label: "Facture B (en retard)", amount: 80, due: "30.12" },
  });
  const { months } = await get<FinancesData>("?date=2030-12-26");
  const items = months[0].items;
  // Two at once: both are kept
  await Promise.all([items[0], items[1]].map(({ id }) => send("/tick", { id, done: true })));
  assert.equal(
    readFileSync(plan, "utf8"),
    PLAN.replace("- [ ] Facture B", "- [x] Facture B").replace("- [ ] Facture A", "- [x] Facture A"),
  );

  const review = { key: "2031-01", income: "1200.50", spent: "480", saved: "400", comment: "" };
  assert.equal((await send("/review", { ...review, key: "2050-01" })).status, 404);
  assert.equal((await send("/review", { ...review, spent: "x" })).status, 400);
  const answer = (await (await send("/review", review)).json()) as FinancesData;
  assert.deepEqual(answer.reviews, [{ key: "2031-01", income: 1200.5, spent: 480, saved: 400, comment: "" }]);
  assert.match(readFileSync(budget, "utf8"), /\| 2031-01 \| 1'200\.50 \| 480\.00 \| 400\.00 \| −20\.00 \| {2}\|/);
  server.close();
  server.closeAllConnections();
  vault.cleanup();
});
