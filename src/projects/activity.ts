// Figures of the activity over 90 days. Pure: tested.
import type { ActivityDay } from "../../shared/types.ts";

type Field = "notes" | "commits";

/** Key figures of the period. A streak still counts if today has no activity yet. */
export function activityFigures(days: ActivityDay[], fields: Field[]) {
  const amount = (d: ActivityDay) => fields.reduce((sum, f) => sum + d[f], 0);
  const activeDays = days.filter((d) => amount(d) > 0).length;
  let end = days.length - 1;
  if (end >= 0 && amount(days[end]) === 0) end--;
  let streak = 0;
  while (end - streak >= 0 && amount(days[end - streak]) > 0) streak++;
  const busiest = days.reduce((best, d) => (amount(d) > amount(best) ? d : best), days[0]);
  return { activeDays, streak, busiest: amount(busiest) > 0 ? busiest : null };
}
