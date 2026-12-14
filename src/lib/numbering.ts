// Invoice numbers: IN- + issue date as MMDDYYYY; a second invoice on the same
// day adds -02, -03 (Brian, Nov 23 2026). Other documents use a counter:
// CLI-0001, PRJ-0001, ES-0001, PAY-0001.

export function invoiceNumberBase(issueDate: Date): string {
  const mm = String(issueDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(issueDate.getUTCDate()).padStart(2, "0");
  const yyyy = issueDate.getUTCFullYear();
  return `IN-${mm}${dd}${yyyy}`;
}

/** Pick the next free number given numbers already used for that date. */
export function nextInvoiceNumber(issueDate: Date, existing: string[]): string {
  const base = invoiceNumberBase(issueDate);
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  for (let n = 2; n < 100; n++) {
    const candidate = `${base}-${String(n).padStart(2, "0")}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error(`Too many invoices on ${base}`);
}

export function formatCounter(prefix: string, value: number): string {
  return `${prefix}-${String(value).padStart(4, "0")}`;
}
