// Read-side helpers: what has been billed, paid and is left per invoice/project.

import { Prisma } from "@prisma/client";
import { db } from "./db";
import { today as todayFn } from "./dates";
import { invoiceStatus, oldestUnpaidDue, scheduleState } from "./billing";

/** Contract value of an estimate = its total + approved change orders under it. */
export async function estimateContractValue(estimateId: string): Promise<number> {
  const est = await db.estimate.findUnique({
    where: { id: estimateId },
    include: { changeOrders: { where: { status: "APPROVED" } } },
  });
  if (!est) return 0;
  return est.totalCents + est.changeOrders.reduce((s, c) => s + c.totalCents, 0);
}

export async function loadInvoice(id: string) {
  const inv = await db.invoice.findUnique({
    where: { id },
    include: {
      lines: { orderBy: { sort: "asc" } },
      schedule: { orderBy: { sort: "asc" } },
      payments: { orderBy: { receivedOn: "asc" } },
      notices: { orderBy: { createdAt: "desc" } },
      project: true,
      client: true,
      service: true,
      estimate: true,
      series: true,
      org: true,
      replaces: { select: { id: true, number: true } },
      reissues: { select: { id: true, number: true } },
    },
  });
  if (!inv) return null;
  const t = todayFn();
  const paidCents = inv.payments.reduce((s, p) => s + p.amountCents, 0);
  const schedule = scheduleState(inv.schedule, paidCents, t);
  const status = invoiceStatus(inv, paidCents, inv.schedule, t);
  return { ...inv, paidCents, balanceCents: inv.totalCents - paidCents, scheduleView: schedule, displayStatus: status };
}

export type InvoiceView = NonNullable<Awaited<ReturnType<typeof loadInvoice>>>;

/** Lightweight list with computed status, for tables and reports. */
export async function listInvoices(where: Prisma.InvoiceWhereInput) {
  const rows = await db.invoice.findMany({
    where,
    include: {
      schedule: { orderBy: { sort: "asc" } },
      payments: true,
      project: { select: { id: true, name: true, number: true } },
      client: { select: { id: true, primaryFirstName: true, primaryLastName: true, number: true } },
    },
    orderBy: [{ issueDate: "desc" }, { number: "desc" }],
  });
  const t = todayFn();
  return rows.map((r) => {
    const paidCents = r.payments.reduce((s, p) => s + p.amountCents, 0);
    return {
      ...r,
      paidCents,
      balanceCents: r.status === "VOID" ? 0 : r.totalCents - paidCents,
      displayStatus: invoiceStatus(r, paidCents, r.schedule, t),
      oldestDue: oldestUnpaidDue(r.schedule, paidCents),
    };
  });
}

export async function projectSummary(projectId: string) {
  const estimates = await db.estimate.findMany({
    where: { projectId, status: "APPROVED" },
  });
  const contractCents = estimates.reduce((s, e) => s + e.totalCents, 0);
  const invoices = await listInvoices({ projectId });
  const live = invoices.filter((i) => i.status !== "VOID" && i.status !== "DRAFT");
  const billedCents = live.reduce((s, i) => s + i.totalCents, 0);
  const paidCents = live.reduce((s, i) => s + i.paidCents, 0);
  return {
    contractCents,
    billedCents,
    paidCents,
    balanceCents: billedCents - paidCents,
    remainingToBillCents: Math.max(0, contractCents - billedCents),
    invoices,
  };
}
