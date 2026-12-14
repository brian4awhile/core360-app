// Pure billing rules: line amounts, totals, payment-schedule status,
// invoice status, AR aging. No database access here, so it is unit-tested.

import { daysBetween } from "./dates";

export type Basis = "FIXED" | "PERCENT" | "QTY_RATE" | "PER_SF";

export interface LineInput {
  basis: Basis;
  amountCents?: number | null; // FIXED
  percentBps?: number | null; // PERCENT
  quantity?: number | null; // QTY_RATE / PER_SF
  rateCents?: number | null; // QTY_RATE / PER_SF
  taxable?: boolean;
}

/** Amount for one invoice line. PERCENT lines bill a share of the contract value. */
export function lineAmount(line: LineInput, contractValueCents: number): number {
  switch (line.basis) {
    case "PERCENT":
      return Math.round((contractValueCents * (line.percentBps ?? 0)) / 10_000);
    case "QTY_RATE":
    case "PER_SF":
      return Math.round((line.quantity ?? 0) * (line.rateCents ?? 0));
    case "FIXED":
    default:
      return line.amountCents ?? 0;
  }
}

export function totals(
  lines: { amountCents: number; taxable?: boolean }[],
  taxRateBps: number,
): { subtotalCents: number; taxCents: number; totalCents: number } {
  const subtotalCents = lines.reduce((s, l) => s + l.amountCents, 0);
  const taxable = lines.filter((l) => l.taxable).reduce((s, l) => s + l.amountCents, 0);
  const taxCents = Math.round((taxable * taxRateBps) / 10_000);
  return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
}

/** Text shown under a line's description, e.g. "percentage payment : 50% payment". */
export function basisLabel(line: LineInput & { unit?: string }): string {
  switch (line.basis) {
    case "PERCENT": {
      const p = (line.percentBps ?? 0) / 100;
      return `percentage payment : ${Number.isInteger(p) ? p : p.toFixed(2)}% payment`;
    }
    case "PER_SF":
      return `${line.quantity ?? 0} sf x $${((line.rateCents ?? 0) / 100).toFixed(2)}/sf`;
    case "QTY_RATE":
      return `${line.quantity ?? 0} ${line.unit || "x"} @ $${((line.rateCents ?? 0) / 100).toFixed(2)}`;
    default:
      return "";
  }
}

/**
 * Split a total into schedule amounts by percentages (e.g. [30,30,30,10]).
 * The last line absorbs rounding so the schedule always sums to the total.
 */
export function splitByPercents(totalCents: number, percents: number[]): number[] {
  if (percents.length === 0) return [totalCents];
  const out = percents.map((p) => Math.round((totalCents * p) / 100));
  const diff = totalCents - out.reduce((s, v) => s + v, 0);
  out[out.length - 1] += diff;
  return out;
}

/** "30/30/30/10" -> [30,30,30,10]; returns [] if it is not a percentage split. */
export function parseSplit(split: string): number[] {
  const parts = split.split("/").map((p) => Number(p.trim()));
  if (parts.length < 2 || parts.some((p) => !Number.isFinite(p) || p <= 0)) return [];
  return parts;
}

export type ScheduleStatus = "Upcoming" | "Due" | "Overdue" | "Partly paid" | "Paid";

export interface ScheduleLineState {
  id: string;
  amountCents: number;
  dueDate: Date;
  paidCents: number;
  status: ScheduleStatus;
}

/**
 * Payments are applied to schedule lines in order (waterfall), so a partial
 * payment always settles the earliest line first.
 */
export function scheduleState(
  lines: { id: string; amountCents: number; dueDate: Date }[],
  paidCents: number,
  today: Date,
): ScheduleLineState[] {
  let remaining = paidCents;
  return lines.map((l) => {
    const applied = Math.max(0, Math.min(remaining, l.amountCents));
    remaining -= applied;
    let status: ScheduleStatus;
    if (applied >= l.amountCents) status = "Paid";
    else if (l.dueDate < today) status = "Overdue";
    else if (applied > 0) status = "Partly paid";
    else if (l.dueDate.getTime() === today.getTime()) status = "Due";
    else status = "Upcoming";
    return { ...l, paidCents: applied, status };
  });
}

export type InvoiceDisplayStatus =
  | "Draft"
  | "Sent"
  | "Viewed"
  | "Partly paid"
  | "Paid"
  | "Overdue"
  | "Void";

export function invoiceStatus(
  inv: { status: string; totalCents: number; viewedAt?: Date | null },
  paidCents: number,
  schedule: { amountCents: number; dueDate: Date }[],
  today: Date,
): InvoiceDisplayStatus {
  if (inv.status === "VOID") return "Void";
  if (inv.status === "DRAFT") return "Draft";
  if (paidCents >= inv.totalCents) return "Paid";
  const states = scheduleState(
    schedule.map((s, i) => ({ id: String(i), ...s })),
    paidCents,
    today,
  );
  if (states.some((s) => s.status === "Overdue")) return "Overdue";
  if (paidCents > 0) return "Partly paid";
  if (inv.viewedAt || inv.status === "VIEWED") return "Viewed";
  return "Sent";
}

/** Earliest unpaid due date, used for aging and late flags. */
export function oldestUnpaidDue(
  schedule: { amountCents: number; dueDate: Date }[],
  paidCents: number,
): Date | null {
  const s = scheduleState(
    schedule.map((x, i) => ({ id: String(i), ...x })),
    paidCents,
    new Date(8640000000000000),
  );
  const open = s.find((x) => x.status !== "Paid");
  return open ? open.dueDate : null;
}

export type AgingBucket = "Current" | "1-30" | "31-60" | "61-90" | "90+";
export const AGING_BUCKETS: AgingBucket[] = ["Current", "1-30", "31-60", "61-90", "90+"];

export function agingBucket(dueDate: Date, today: Date): AgingBucket {
  const late = daysBetween(dueDate, today);
  if (late <= 0) return "Current";
  if (late <= 30) return "1-30";
  if (late <= 60) return "31-60";
  if (late <= 90) return "61-90";
  return "90+";
}
