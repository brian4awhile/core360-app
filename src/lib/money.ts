// Money is stored as integer cents everywhere.

export function formatCents(cents: number | null | undefined): string {
  const v = (cents ?? 0) / 100;
  return v.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** "19,295.00", "$19295", "19295.5" -> cents. Returns null when not a number. */
export function parseDollars(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/[$,\s]/g, "");
  if (s === "") return null;
  if (!/^-?\d*(\.\d*)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

/** "50" or "50%" -> 5000 basis points. */
export function parsePercentBps(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/[%\s]/g, "");
  if (s === "") return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function formatBps(bps: number | null | undefined): string {
  const v = (bps ?? 0) / 100;
  return `${Number.isInteger(v) ? v : v.toFixed(2)}%`;
}

export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2);
}
