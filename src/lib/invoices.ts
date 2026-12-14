// Write-side invoice operations. Issued invoices are locked: only drafts can
// change; corrections are made by voiding and reissuing.

import { BillingBasis, Prisma } from "@prisma/client";
import { db } from "./db";
import { audit } from "./audit";
import { addDays, today } from "./dates";
import { lineAmount, totals } from "./billing";
import { nextInvoiceNumber, invoiceNumberBase } from "./numbering";
import { estimateContractValue } from "./ledger";
import { randomToken } from "./crypto";

export interface LineDraft {
  groupHeader?: string;
  description: string;
  basis: BillingBasis;
  percentBps?: number | null;
  quantity?: number | null;
  rateCents?: number | null;
  amountCents?: number | null;
  taxable?: boolean;
}

export interface ScheduleDraft {
  label: string;
  amountCents: number;
  dueDate: Date;
}

export async function suggestInvoiceNumber(orgId: string, issueDate: Date, excludeId?: string) {
  const base = invoiceNumberBase(issueDate);
  const used = await db.invoice.findMany({
    where: { orgId, number: { startsWith: base }, NOT: excludeId ? { id: excludeId } : undefined },
    select: { number: true },
  });
  return nextInvoiceNumber(issueDate, used.map((u) => u.number));
}

export async function computeLines(lines: LineDraft[], estimateId: string | null) {
  const contract = estimateId ? await estimateContractValue(estimateId) : 0;
  return lines.map((l, i) => ({
    sort: i,
    groupHeader: l.groupHeader ?? "",
    description: l.description,
    basis: l.basis,
    percentBps: l.basis === "PERCENT" ? l.percentBps ?? 0 : null,
    quantity: l.basis === "QTY_RATE" || l.basis === "PER_SF" ? new Prisma.Decimal(l.quantity ?? 0) : null,
    rateCents: l.basis === "QTY_RATE" || l.basis === "PER_SF" ? l.rateCents ?? 0 : null,
    amountCents: lineAmount(
      { basis: l.basis, amountCents: l.amountCents, percentBps: l.percentBps, quantity: l.quantity, rateCents: l.rateCents },
      contract,
    ),
    taxable: !!l.taxable,
  }));
}

/** Default schedule: one "Payment 1" line for the full amount, due issue date + terms. */
export function defaultSchedule(totalCents: number, issueDate: Date, termsDays: number): ScheduleDraft[] {
  return [{ label: "Payment 1", amountCents: totalCents, dueDate: addDays(issueDate, termsDays) }];
}

export async function createInvoice(opts: {
  orgId: string;
  actor: string;
  projectId: string;
  serviceId?: string | null;
  estimateId?: string | null;
  issueDate?: Date;
  termsDays?: number;
  number?: string;
  description?: string;
  memo?: string;
  lines: LineDraft[];
  schedule?: ScheduleDraft[];
  seriesId?: string;
  seriesMonth?: number;
  replacesId?: string;
}) {
  const project = await db.project.findUniqueOrThrow({ where: { id: opts.projectId } });
  const org = await db.organization.findUniqueOrThrow({ where: { id: opts.orgId } });
  const issueDate = opts.issueDate ?? today();
  const termsDays = opts.termsDays ?? org.defaultTermsDays;
  const lines = await computeLines(opts.lines, opts.estimateId ?? null);
  const t = totals(lines, project.taxRateBps);
  const schedule = opts.schedule && opts.schedule.length ? opts.schedule : defaultSchedule(t.totalCents, issueDate, termsDays);
  const number = opts.number?.trim() || (await suggestInvoiceNumber(opts.orgId, issueDate));
  const inv = await db.invoice.create({
    data: {
      orgId: opts.orgId,
      number,
      legacyNumber: !!opts.number && !opts.number.startsWith(invoiceNumberBase(issueDate)),
      projectId: project.id,
      clientId: project.clientId,
      serviceId: opts.serviceId || null,
      estimateId: opts.estimateId || null,
      seriesId: opts.seriesId,
      seriesMonth: opts.seriesMonth,
      replacesId: opts.replacesId,
      issueDate,
      termsDays,
      description: opts.description ?? "",
      memo: opts.memo ?? "",
      termsText: org.defaultTermsText,
      taxRateBps: project.taxRateBps,
      ...t,
      lines: { create: lines },
      schedule: { create: schedule.map((s, i) => ({ ...s, sort: i })) },
    },
  });
  await audit(opts.orgId, opts.actor, "invoice.create", "invoice", inv.id, { number });
  return inv;
}

export class LockedError extends Error {
  constructor() {
    super("This invoice has been issued and is locked. Void and reissue it to make changes.");
  }
}

export async function updateDraftInvoice(
  id: string,
  actor: string,
  patch: {
    number: string;
    issueDate: Date;
    termsDays: number;
    serviceId: string | null;
    estimateId: string | null;
    description: string;
    memo: string;
    termsText: string;
    notes: string;
    remindersEnabled: boolean;
    lines: LineDraft[];
    schedule: ScheduleDraft[];
  },
) {
  const inv = await db.invoice.findUniqueOrThrow({ where: { id }, include: { project: true } });
  if (inv.status !== "DRAFT") throw new LockedError();
  const lines = await computeLines(patch.lines, patch.estimateId);
  const t = totals(lines, inv.taxRateBps);
  let schedule = patch.schedule.length ? patch.schedule : defaultSchedule(t.totalCents, patch.issueDate, patch.termsDays);
  // Last schedule line absorbs any difference so the schedule always matches the total.
  const sum = schedule.reduce((s, l) => s + l.amountCents, 0);
  if (sum !== t.totalCents) {
    schedule = schedule.map((l, i) =>
      i === schedule.length - 1 ? { ...l, amountCents: l.amountCents + (t.totalCents - sum) } : l,
    );
  }
  await db.$transaction([
    db.invoiceLine.deleteMany({ where: { invoiceId: id } }),
    db.paymentScheduleLine.deleteMany({ where: { invoiceId: id } }),
    db.invoice.update({
      where: { id },
      data: {
        number: patch.number,
        issueDate: patch.issueDate,
        termsDays: patch.termsDays,
        serviceId: patch.serviceId,
        estimateId: patch.estimateId,
        description: patch.description,
        memo: patch.memo,
        termsText: patch.termsText,
        notes: patch.notes,
        remindersEnabled: patch.remindersEnabled,
        ...t,
        lines: { create: lines },
        schedule: { create: schedule.map((s, i) => ({ ...s, sort: i })) },
      },
    }),
  ]);
  await audit(inv.orgId, actor, "invoice.update", "invoice", id);
}

export async function ensureShareToken(id: string): Promise<string> {
  const inv = await db.invoice.findUniqueOrThrow({ where: { id } });
  if (inv.shareToken) return inv.shareToken;
  const token = randomToken(24);
  await db.invoice.update({ where: { id }, data: { shareToken: token } });
  return token;
}

/** Void and copy into a new draft (same lines and schedule), linked to the original. */
export async function voidAndReissue(id: string, actor: string, reason: string) {
  const inv = await db.invoice.findUniqueOrThrow({
    where: { id },
    include: { lines: { orderBy: { sort: "asc" } }, schedule: { orderBy: { sort: "asc" } }, payments: true },
  });
  if (inv.payments.length) throw new Error("This invoice has payments logged. Remove or move them before voiding.");
  await db.invoice.update({
    where: { id },
    data: { status: "VOID", voidedAt: new Date(), voidReason: reason, shareToken: null },
  });
  await audit(inv.orgId, actor, "invoice.void", "invoice", id, { reason });
  const copy = await createInvoice({
    orgId: inv.orgId,
    actor,
    projectId: inv.projectId,
    serviceId: inv.serviceId,
    estimateId: inv.estimateId,
    termsDays: inv.termsDays,
    description: inv.description,
    memo: inv.memo,
    replacesId: inv.id,
    seriesId: inv.seriesId ?? undefined,
    seriesMonth: inv.seriesMonth ?? undefined,
    lines: inv.lines.map((l) => ({
      groupHeader: l.groupHeader,
      description: l.description,
      basis: l.basis,
      percentBps: l.percentBps,
      quantity: l.quantity ? Number(l.quantity) : null,
      rateCents: l.rateCents,
      amountCents: l.amountCents,
      taxable: l.taxable,
    })),
  });
  return copy;
}

function clientEmails(c: { primaryEmail: string; secondaryEmail: string }) {
  return [c.primaryEmail, c.secondaryEmail].map((e) => e.trim()).filter(Boolean);
}

/** Issue the invoice: lock it, create its private link, email the client a link (never bank details). */
export async function sendInvoice(id: string, actor: string) {
  const { sendEmail, appUrl } = await import("./email");
  const { formatCents } = await import("./money");
  const { formatDate } = await import("./dates");
  const inv = await db.invoice.findUniqueOrThrow({
    where: { id },
    include: { client: true, project: true, org: true, schedule: { orderBy: { sort: "asc" } } },
  });
  if (inv.status === "VOID") throw new Error("Void invoices can't be sent.");
  if (inv.totalCents <= 0) throw new Error("Add at least one line with an amount before sending.");
  const token = await ensureShareToken(id);
  if (inv.status === "DRAFT") {
    await db.invoice.update({ where: { id }, data: { status: "SENT", sentAt: new Date(), sentVia: "Email" } });
  }
  const link = appUrl(`/i/${token}`);
  const due = inv.schedule[0]?.dueDate;
  for (const to of clientEmails(inv.client)) {
    await sendEmail({
      to,
      subject: `Invoice ${inv.number} from ${inv.org.name} – ${inv.project.name}`,
      body:
        `Hello ${inv.client.primaryFirstName},\n\n` +
        `Invoice ${inv.number} for ${inv.project.name} is ready: ${formatCents(inv.totalCents)}` +
        (due ? `, first payment due ${formatDate(due)}` : "") +
        `.\n\nView, download and see payment instructions here:\n${link}\n\n` +
        `${inv.org.name} will never change bank details by email. If you receive such a request, call ${inv.org.phone || "us"} to confirm.\n`,
      kind: "invoice_sent",
    });
  }
  await audit(inv.orgId, actor, "invoice.send", "invoice", id);
}

export async function logPayment(opts: {
  invoiceId: string;
  actor: string;
  actorUserId?: string;
  amountCents: number;
  receivedOn: Date;
  method: "ACH" | "WIRE" | "CHECK" | "CASH" | "CARD" | "OTHER";
  reference: string;
  notes: string;
  noticeId?: string;
  sendReceipt: boolean;
}) {
  const { nextNumber } = await import("./counters");
  const { sendEmail, appUrl } = await import("./email");
  const { formatCents } = await import("./money");
  const { formatDate } = await import("./dates");
  const inv = await db.invoice.findUniqueOrThrow({
    where: { id: opts.invoiceId },
    include: { client: true, org: true, payments: true, project: true },
  });
  if (inv.status === "DRAFT" || inv.status === "VOID") throw new Error("Payments can only be logged on issued invoices.");
  if (opts.amountCents <= 0) throw new Error("Enter an amount greater than zero.");
  const number = await nextNumber(inv.orgId, "PAY");
  const p = await db.payment.create({
    data: {
      orgId: inv.orgId,
      number,
      invoiceId: inv.id,
      amountCents: opts.amountCents,
      receivedOn: opts.receivedOn,
      method: opts.method,
      reference: opts.reference,
      notes: opts.notes,
      recordedById: opts.actorUserId,
    },
  });
  if (opts.noticeId) {
    await db.paymentNotice.update({ where: { id: opts.noticeId }, data: { status: "CONFIRMED" } });
  }
  await audit(inv.orgId, opts.actor, "payment.create", "payment", p.id, {
    invoice: inv.number,
    amountCents: opts.amountCents,
  });
  if (opts.sendReceipt) {
    const paid = inv.payments.reduce((s, x) => s + x.amountCents, 0) + opts.amountCents;
    const token = await ensureShareToken(inv.id);
    for (const to of clientEmails(inv.client)) {
      await sendEmail({
        to,
        subject: `Payment received – ${inv.number}`,
        body:
          `Thank you. We received ${formatCents(opts.amountCents)} on ${formatDate(opts.receivedOn)} for invoice ${inv.number} (${inv.project.name}).\n` +
          `Balance remaining on this invoice: ${formatCents(inv.totalCents - paid)}.\n\nReceipt and history: ${appUrl(`/i/${token}`)}\n`,
        kind: "receipt",
      });
    }
  }
  return p;
}
