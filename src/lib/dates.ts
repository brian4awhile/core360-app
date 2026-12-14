// Calendar dates (issue date, due date) are stored as Postgres DATE and handled
// here as UTC-midnight Date objects. "Today" is taken in the business time zone.

export const APP_TIMEZONE = process.env.APP_TIMEZONE || "America/Phoenix";

export function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseYmd(s: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`Bad date: ${s}`);
  return new Date(`${s}T00:00:00.000Z`);
}

export function today(now: Date = new Date(), tz: string = APP_TIMEZONE): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parseYmd(parts);
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86_400_000);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

/** Same day-of-month, n months later; clamps to the month's last day. */
export function addMonthsClamped(start: Date, months: number, dayOfMonth: number): Date {
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(dayOfMonth, lastDay)));
}

export function formatDate(d: Date | null | undefined): string {
  if (!d) return "";
  return d.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
