import { describe, expect, it } from "vitest";
import { lineAmount, totals, splitByPercents, parseSplit, scheduleState, invoiceStatus, agingBucket, basisLabel } from "../src/lib/billing";
import { nextInvoiceNumber, invoiceNumberBase } from "../src/lib/numbering";
import { addMonthsClamped, parseYmd, today, addDays } from "../src/lib/dates";
import { lineText } from "../src/lib/recurring";
import { parseDollars, parsePercentBps } from "../src/lib/money";

const d = parseYmd;

describe("invoice numbers", () => {
  it("uses IN- + MMDDYYYY", () => {
    expect(invoiceNumberBase(d("2026-11-23"))).toBe("IN-11232026");
  });
  it("adds -02, -03 for more invoices the same day", () => {
    expect(nextInvoiceNumber(d("2026-11-23"), [])).toBe("IN-11232026");
    expect(nextInvoiceNumber(d("2026-11-23"), ["IN-11232026"])).toBe("IN-11232026-02");
    expect(nextInvoiceNumber(d("2026-11-23"), ["IN-11232026", "IN-11232026-02"])).toBe("IN-11232026-03");
  });
});

describe("line amounts", () => {
  it("bills a percentage of the contract value", () => {
    // IN-10079: 50% payment of a $38,590 updated floor plan design = $19,295
    expect(lineAmount({ basis: "PERCENT", percentBps: 5000 }, 3_859_000)).toBe(1_929_500);
  });
  it("prices $/SF x area and hours x rate", () => {
    expect(lineAmount({ basis: "PER_SF", quantity: 1135, rateCents: 3400 }, 0)).toBe(3_859_000);
    expect(lineAmount({ basis: "QTY_RATE", quantity: 2.5, rateCents: 25000 }, 0)).toBe(62_500);
  });
  it("shows the billing basis the way the Houzz invoice does", () => {
    expect(basisLabel({ basis: "PERCENT", percentBps: 5000 })).toBe("percentage payment : 50% payment");
  });
  it("applies tax only to taxable lines", () => {
    expect(totals([{ amountCents: 10000, taxable: true }, { amountCents: 5000 }], 800)).toEqual({ subtotalCents: 15000, taxCents: 800, totalCents: 15800 });
  });
});

describe("payment schedules", () => {
  it("splits by percentages with the last line absorbing rounding", () => {
    const parts = splitByPercents(1_000_001, parseSplit("30/30/30/10"));
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1_000_001);
    expect(parts[0]).toBe(300_000);
  });
  it("rejects non-percentage splits", () => {
    expect(parseSplit("Monthly")).toEqual([]);
  });
  it("applies payments to the earliest line first", () => {
    const t = d("2026-12-14");
    const lines = [
      { id: "a", amountCents: 1000, dueDate: d("2026-12-01") },
      { id: "b", amountCents: 1000, dueDate: d("2026-12-20") },
    ];
    const s = scheduleState(lines, 1500, t);
    expect(s.map((x) => x.status)).toEqual(["Paid", "Partly paid"]);
    expect(scheduleState(lines, 500, t).map((x) => x.status)).toEqual(["Overdue", "Upcoming"]);
  });
});

describe("invoice status", () => {
  const sched = [{ amountCents: 1000, dueDate: d("2026-12-10") }];
  it("goes from sent to overdue to partly paid / paid", () => {
    expect(invoiceStatus({ status: "SENT", totalCents: 1000 }, 0, sched, d("2026-12-05"))).toBe("Sent");
    expect(invoiceStatus({ status: "SENT", totalCents: 1000 }, 0, sched, d("2026-12-14"))).toBe("Overdue");
    expect(invoiceStatus({ status: "SENT", totalCents: 1000 }, 1000, sched, d("2026-12-14"))).toBe("Paid");
    expect(invoiceStatus({ status: "VIEWED", totalCents: 1000, viewedAt: new Date() }, 0, sched, d("2026-12-05"))).toBe("Viewed");
    expect(invoiceStatus({ status: "VOID", totalCents: 1000 }, 0, sched, d("2026-12-14"))).toBe("Void");
  });
});

describe("aging", () => {
  it("buckets by days past due", () => {
    const t = d("2026-12-31");
    expect(agingBucket(d("2027-01-05"), t)).toBe("Current");
    expect(agingBucket(d("2026-12-15"), t)).toBe("1-30");
    expect(agingBucket(d("2026-11-15"), t)).toBe("31-60");
    expect(agingBucket(d("2026-09-01"), t)).toBe("90+");
  });
});

describe("dates and recurring", () => {
  it("keeps the same day each month, clamping short months", () => {
    expect(addMonthsClamped(d("2026-01-31"), 1, 31).toISOString().slice(0, 10)).toBe("2026-02-28");
    expect(addMonthsClamped(d("2026-11-24"), 3, 24).toISOString().slice(0, 10)).toBe("2027-02-24");
  });
  it("labels the month of a minimum term", () => {
    expect(lineText({ startDate: d("2026-11-24"), dayOfMonth: 24, minimumMonths: 9, lineTemplate: "Design Phase, month {n} of {min} minimum", status: "ACTIVE" }, 2)).toBe("Design Phase, month 2 of 9 minimum");
  });
  it("takes today in the business time zone", () => {
    // 2026-12-15 03:00 UTC is still Dec 14 in Arizona
    expect(today(new Date("2026-12-15T03:00:00Z"), "America/Phoenix").toISOString().slice(0, 10)).toBe("2026-12-14");
    expect(addDays(d("2026-10-12"), 16).toISOString().slice(0, 10)).toBe("2026-10-28");
  });
});

describe("money parsing", () => {
  it("parses dollars and percents", () => {
    expect(parseDollars("$19,295.00")).toBe(1_929_500);
    expect(parseDollars("abc")).toBeNull();
    expect(parsePercentBps("50%")).toBe(5000);
  });
});
