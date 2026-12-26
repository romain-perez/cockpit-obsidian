// Finances module: the budget plan and the monthly reviews, two notes of the vault (config: finances).
//   GET  /api/finances           whole plan, reviews
//   GET  /api/finances/summary   what the home tile shows once turned over (never sent before)
//   POST /api/finances/tick      { id, done }                                  a line of the plan
//   POST /api/finances/review    { key, income, spent, saved, comment }        amounts as typed
// Both POST answer with the new data. The notes are written through safe-write only.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "../../config.ts";
import { isIsoDate, today } from "../../core/dates.ts";
import { HttpError, sendJson } from "../../core/http.ts";
import type { CockpitModule } from "../../core/module.ts";
import { updateFile } from "../../core/safe-write.ts";
import { livingOf, monthAt, nextItem, plannedSpending } from "../../../shared/finances.ts";
import type { FinancesData, FinancesSummary } from "../../../shared/types.ts";
import { checkReview, parsePlan, parseReviews, tickItem, writeReview } from "./plan.ts";

const read = (file: string | null): string | null => {
  const path = file && join(config().vault.path, file);
  return path && existsSync(path) ? readFileSync(path, "utf8") : null;
};

export function buildFinances(day: string): FinancesData {
  const { planFile, reviewFile } = config().finances;
  const plan = read(planFile);
  const reviews = read(reviewFile);
  const months = plan ? parsePlan(plan) : [];
  const problem = !planFile
    ? "Le plan n'est pas configuré : option « finances.planFile » de cockpit.config.json."
    : plan === null
      ? `Note introuvable : ${planFile}`
      : !months.length
        ? `Aucun mois lisible dans ${planFile}`
        : null;
  return { today: day, months, reviews: reviews ? parseReviews(reviews) : [], canReview: reviews !== null, planFile, reviewFile, problem };
}

export function buildSummary(day: string): FinancesSummary {
  const { months, problem } = buildFinances(day);
  const month = monthAt(months, day);
  if (!month) return { problem, month: null };
  const next = nextItem(month);
  return {
    problem: null,
    month: {
      name: month.name,
      end: month.end,
      living: livingOf(month),
      next: next && { label: next.label, amount: next.amount!, due: next.due },
    },
  };
}

const noteOf = (file: string | null): string => {
  if (!file || read(file) === null) throw new HttpError(404, "Note introuvable : vérifie la section « finances » de la configuration.");
  return join(config().vault.path, file);
};

export const financesModule: CockpitModule = {
  manifest: {
    id: "finances",
    name: "Finances",
    version: "1.0.0",
    icon: "stats",
    description: "Budget du mois, factures et remboursements.",
  },
  registerRoutes(router) {
    const dayOf = (url: URL) => {
      const asked = url.searchParams.get("date");
      return asked && isIsoDate(asked) ? asked : today();
    };
    router.get("", ({ url, res }) => sendJson(res, buildFinances(dayOf(url))));
    router.get("/summary", ({ url, res }) => sendJson(res, buildSummary(dayOf(url))));
    router.post("/tick", async ({ url, res, body }) => {
      const { id, done } = await body();
      await updateFile(noteOf(config().finances.planFile), (text) => {
        const content = tickItem(text ?? "", String(id), done === true);
        if (content === null) throw new HttpError(404, "Ligne introuvable : le plan a peut-être changé.");
        return { content, value: undefined };
      });
      sendJson(res, buildFinances(dayOf(url)));
    });
    router.post("/review", async ({ url, res, body }) => {
      const checked = checkReview(await body());
      if ("error" in checked) throw new HttpError(400, checked.error);
      const month = buildFinances(dayOf(url)).months.find((m) => m.key === checked.review.key);
      if (!month) throw new HttpError(404, "Ce mois n'est pas dans le plan.");
      await updateFile(noteOf(config().finances.reviewFile), (text) => {
        const content = writeReview(text ?? "", checked.review, plannedSpending(month));
        if (content === null) throw new HttpError(409, "Le tableau du suivi mensuel est introuvable dans la note.");
        return { content, value: undefined };
      });
      sendJson(res, buildFinances(dayOf(url)));
    });
  },
};
