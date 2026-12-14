// Monthly recurring billing (e.g. Roberts design phase: $10,000/month,
// first due on signing, 9-month minimum, then monthly until permits issued).

import { addMonthsClamped } from "./dates";

export interface SeriesLike {
  startDate: Date;
  dayOfMonth: number;
  minimumMonths: number;
  lineTemplate: string;
  status: string;
}

/**
 * Issue date for month n (1-based). Month 1 is the start date; later months
 * fall on dayOfMonth. `skippedMonths` shifts the calendar after a pause, so a
 * suspension extends the schedule by the same time.
 */
export function issueDateForMonth(s: SeriesLike, n: number, skippedMonths = 0): Date {
  if (n === 1) return s.startDate;
  return addMonthsClamped(s.startDate, n - 1 + skippedMonths, s.dayOfMonth);
}

export function lineText(s: SeriesLike, n: number): string {
  return s.lineTemplate
    .replaceAll("{n}", String(n))
    .replaceAll("{min}", String(s.minimumMonths));
}

/** Months still due under the minimum term. */
export function monthsLeftInMinimum(s: SeriesLike, billed: number): number {
  return Math.max(0, s.minimumMonths - billed);
}
