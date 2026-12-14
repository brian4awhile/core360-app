// Reports: AR aging, payments received, billed vs contract, cash-basis P&L.

import { db } from "./db";
import { listInvoices } from "./ledger";
import { agingBucket, AGING_BUCKETS, scheduleState } from "./billing";
import { today as todayFn, ymd } from "./dates";

export async function arAging(orgId: string, today = todayFn()) {
  const invoices = await listInvoices({ orgId, status: { in: ["SENT", "VIEWED"] } });
  const rows: { invoice: string; invoiceId: string; project: string; label: string; due: Date; bucket: string; openCents: number }[] = [];
  for (const inv of invoices) {
    const st = scheduleState(inv.schedule, inv.paidCents, today);
    inv.schedule.forEach((s, i) => {
      const open = s.amountCents - st[i].paidCents;
      if (open > 0) rows.push({ invoice: inv.number, invoiceId: inv.id, project: inv.project.name, label: s.label, due: s.dueDate, bucket: agingBucket(s.dueDate, today), openCents: open });
    });
  }
  const totals = Object.fromEntries(AGING_BUCKETS.map((b) => [b, rows.filter((r) => r.bucket === b).reduce((a, r) => a + r.openCents, 0)]));
  return { rows: rows.sort((a, b) => a.due.getTime() - b.due.getTime()), totals };
}

export async function paymentsReceived(orgId: string, from: Date, to: Date) {
  return db.payment.findMany({
    where: { orgId, receivedOn: { gte: from, lte: to } },
    include: { invoice: { include: { project: true, service: true } } },
    orderBy: { receivedOn: "asc" },
  });
}

export async function billedVsContract(orgId: string) {
  const projects = await db.project.findMany({ where: { orgId }, include: { client: true }, orderBy: { name: "asc" } });
  const out = [];
  for (const p of projects) {
    const est = await db.estimate.aggregate({ where: { projectId: p.id, status: "APPROVED" }, _sum: { totalCents: true } });
    const invs = await listInvoices({ projectId: p.id, status: { in: ["SENT", "VIEWED"] } });
    const billed = invs.reduce((a, i) => a + i.totalCents, 0);
    const paid = invs.reduce((a, i) => a + i.paidCents, 0);
    out.push({ project: p.name, projectId: p.id, contract: est._sum.totalCents ?? 0, billed, paid, balance: billed - paid });
  }
  return out;
}

/**
 * Cash-basis P&L by month: income = payments received by service,
 * expenses = expenses by category. Matches the CRM workbook's P&L tab.
 */
export async function profitAndLoss(orgId: string, year: number) {
  const from = new Date(Date.UTC(year, 0, 1));
  const to = new Date(Date.UTC(year, 11, 31));
  const payments = await paymentsReceived(orgId, from, to);
  const expenses = await db.expense.findMany({ where: { orgId, date: { gte: from, lte: to } }, include: { category: true } });
  const months = Array.from({ length: 12 }, (_, i) => i);
  const income = new Map<string, number[]>();
  for (const p of payments) {
    const key = p.invoice.service ? `${p.invoice.service.code} · ${p.invoice.service.name}` : "Unassigned service";
    if (!income.has(key)) income.set(key, Array(12).fill(0));
    income.get(key)![p.receivedOn.getUTCMonth()] += p.amountCents;
  }
  const cost = new Map<string, { group: string; m: number[] }>();
  for (const e of expenses) {
    const key = e.category.name;
    if (!cost.has(key)) cost.set(key, { group: e.category.group, m: Array(12).fill(0) });
    cost.get(key)!.m[e.date.getUTCMonth()] += e.amountCents;
  }
  const sum = (rows: number[][]) => months.map((i) => rows.reduce((a, r) => a + r[i], 0));
  const incomeTotal = sum([...income.values()]);
  const cos = [...cost.entries()].filter(([, v]) => v.group === "Cost of services");
  const opx = [...cost.entries()].filter(([, v]) => v.group !== "Cost of services");
  const cosTotal = sum(cos.map(([, v]) => v.m));
  const opxTotal = sum(opx.map(([, v]) => v.m));
  const gross = months.map((i) => incomeTotal[i] - cosTotal[i]);
  const net = months.map((i) => gross[i] - opxTotal[i]);
  return { year, income: [...income.entries()], incomeTotal, cos, cosTotal, gross, opx, opxTotal, net };
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((c) => {
    const s = String(c);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");
}

export const dollars = (c: number) => (c / 100).toFixed(2);
export { ymd };
