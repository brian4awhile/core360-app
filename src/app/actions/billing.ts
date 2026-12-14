"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { nextNumber } from "@/lib/counters";
import { str, int, bool, date, cents, opt, errMsg } from "@/lib/form";
import { parseYmd, today, addMonthsClamped } from "@/lib/dates";
import { createInvoice, updateDraftInvoice, sendInvoice, voidAndReissue, logPayment, ensureShareToken } from "@/lib/invoices";
import { randomToken } from "@/lib/crypto";
import { appUrl, sendEmail } from "@/lib/email";
import { formatCents, parsePercentBps } from "@/lib/money";
import { parseSplit } from "@/lib/billing";

const back = (path: string, kind: "ok" | "err", msg: string) => redirect(`${path}?${kind}=${encodeURIComponent(msg)}`);

// ------------------------------------------------------------------ estimates

const EstLines = z.array(
  z.object({
    groupHeader: z.string().default(""),
    description: z.string(),
    quantity: z.number(),
    unit: z.string(),
    rateCents: z.number().int(),
    taxable: z.boolean().default(false),
  }),
);

export async function newEstimate(projectId: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const project = await db.project.findFirstOrThrow({ where: { id: projectId, orgId: u.orgId } });
  const parentId = opt(fd, "parentId");
  const serviceId = opt(fd, "serviceId");
  const service = serviceId ? await db.service.findUnique({ where: { id: serviceId } }) : null;
  const e = await db.estimate.create({
    data: {
      orgId: u.orgId,
      number: await nextNumber(u.orgId, parentId ? "CO" : "ES"),
      kind: parentId ? "CHANGE_ORDER" : "ESTIMATE",
      parentId,
      projectId: project.id,
      serviceId,
      title: str(fd, "title") || (parentId ? "Change order" : service?.name || "Estimate"),
      paymentSplit: service?.defaultSplit && parseSplit(service.defaultSplit).length ? service.defaultSplit : "",
    },
  });
  await audit(u.orgId, u.email, "estimate.create", "estimate", e.id);
  redirect(`/estimates/${e.id}`);
}

export async function saveEstimate(id: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const e = await db.estimate.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  if (e.status !== "DRAFT") back(`/estimates/${id}`, "err", "Only drafts can be edited.");
  const lines = EstLines.parse(JSON.parse(str(fd, "lines") || "[]"));
  const rows = lines.map((l, i) => ({
    sort: i,
    groupHeader: l.groupHeader,
    description: l.description,
    quantity: new Prisma.Decimal(l.quantity),
    unit: l.unit,
    rateCents: l.rateCents,
    amountCents: Math.round(l.quantity * l.rateCents),
    taxable: l.taxable,
  }));
  await db.$transaction([
    db.estimateLine.deleteMany({ where: { estimateId: id } }),
    db.estimate.update({
      where: { id },
      data: {
        title: str(fd, "title"),
        serviceId: opt(fd, "serviceId"),
        paymentSplit: str(fd, "paymentSplit"),
        termsText: str(fd, "termsText"),
        memo: str(fd, "memo"),
        totalCents: rows.reduce((s, r) => s + r.amountCents, 0),
        lines: { create: rows },
      },
    }),
  ]);
  await audit(u.orgId, u.email, "estimate.update", "estimate", id);
  back(`/estimates/${id}`, "ok", "Saved");
}

export async function sendEstimate(id: string) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const e = await db.estimate.findFirstOrThrow({ where: { id, orgId: u.orgId }, include: { project: { include: { client: true } }, org: true } });
  if (e.totalCents <= 0) back(`/estimates/${id}`, "err", "Add lines before sending.");
  const token = e.shareToken ?? randomToken(24);
  await db.estimate.update({
    where: { id },
    data: { shareToken: token, status: e.status === "DRAFT" ? "SENT" : e.status, sentAt: e.sentAt ?? new Date() },
  });
  const c = e.project.client;
  for (const to of [c.primaryEmail, c.secondaryEmail].filter(Boolean)) {
    await sendEmail({
      to,
      subject: `${e.kind === "CHANGE_ORDER" ? "Change order" : "Estimate"} ${e.number} from ${e.org.name} – ${e.project.name}`,
      body: `Hello ${c.primaryFirstName},\n\n${e.title} (${formatCents(e.totalCents)}) is ready for your review and approval:\n${appUrl(`/e/${token}`)}\n`,
      kind: "estimate_sent",
    });
  }
  await audit(u.orgId, u.email, "estimate.send", "estimate", id);
  back(`/estimates/${id}`, "ok", "Sent. The client can review and approve it on the portal.");
}

/** Staff record an approval received outside the portal (e.g. signed agreement). */
export async function approveEstimateManually(id: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const e = await db.estimate.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  if (e.status === "APPROVED" || e.status === "VOID") back(`/estimates/${id}`, "err", "Already approved or void.");
  await db.estimate.update({
    where: { id },
    data: {
      status: "APPROVED",
      approvedAt: date(fd, "approvedOn") ?? new Date(),
      approvedByName: str(fd, "approvedByName") || "Recorded by staff",
      approvedIp: `staff:${u.email}`,
    },
  });
  await audit(u.orgId, u.email, "estimate.approve_manual", "estimate", id, { by: str(fd, "approvedByName") });
  back(`/estimates/${id}`, "ok", "Marked approved. It now sets the contract value.");
}

export async function setEstimateStatus(id: string, status: "DECLINED" | "VOID" | "DRAFT") {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const e = await db.estimate.findFirstOrThrow({ where: { id, orgId: u.orgId }, include: { invoices: { where: { status: { not: "VOID" } } } } });
  if (status === "VOID" && e.invoices.length) back(`/estimates/${id}`, "err", "Invoices bill against this estimate. Void them first.");
  if (status === "DRAFT" && e.status === "APPROVED") back(`/estimates/${id}`, "err", "Approved estimates are locked. Create a change order instead.");
  await db.estimate.update({ where: { id }, data: { status, version: status === "DRAFT" ? e.version + 1 : e.version } });
  await audit(u.orgId, u.email, `estimate.${status.toLowerCase()}`, "estimate", id);
  back(`/estimates/${id}`, "ok", `Status set to ${status.toLowerCase()}`);
}

/** Create a draft invoice billing a percentage of the approved estimate. */
export async function invoiceFromEstimate(id: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const e = await db.estimate.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  if (e.status !== "APPROVED") back(`/estimates/${id}`, "err", "Approve the estimate first.");
  const pct = parsePercentBps(str(fd, "percent"));
  if (!pct || pct <= 0) back(`/estimates/${id}`, "err", "Enter a percentage.");
  const inv = await createInvoice({
    orgId: u.orgId,
    actor: u.email,
    projectId: e.projectId,
    serviceId: e.serviceId,
    estimateId: e.id,
    lines: [{ groupHeader: str(fd, "groupHeader"), description: str(fd, "description") || e.title, basis: "PERCENT", percentBps: pct! }],
  });
  redirect(`/invoices/${inv.id}`);
}

// ------------------------------------------------------------------ invoices

const Payload = z.object({
  lines: z.array(
    z.object({
      groupHeader: z.string().default(""),
      description: z.string(),
      basis: z.enum(["FIXED", "PERCENT", "QTY_RATE", "PER_SF"]),
      percentBps: z.number().int().nullable().optional(),
      quantity: z.number().nullable().optional(),
      rateCents: z.number().int().nullable().optional(),
      amountCents: z.number().int().nullable().optional(),
      taxable: z.boolean().default(false),
    }),
  ),
  schedule: z.array(z.object({ label: z.string(), amountCents: z.number().int(), dueDate: z.string() })),
});

export async function newInvoice(projectId: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const project = await db.project.findFirstOrThrow({ where: { id: projectId, orgId: u.orgId } });
  const inv = await createInvoice({
    orgId: u.orgId,
    actor: u.email,
    projectId: project.id,
    serviceId: opt(fd, "serviceId"),
    number: str(fd, "number") || undefined,
    issueDate: date(fd, "issueDate") ?? undefined,
    lines: [],
  });
  redirect(`/invoices/${inv.id}`);
}

export async function saveInvoice(id: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  await db.invoice.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  try {
    const p = Payload.parse(JSON.parse(str(fd, "payload")));
    const issueDate = date(fd, "issueDate") ?? today();
    await updateDraftInvoice(id, u.email, {
      number: str(fd, "number"),
      issueDate,
      termsDays: int(fd, "termsDays", 10),
      serviceId: opt(fd, "serviceId"),
      estimateId: opt(fd, "estimateId"),
      description: str(fd, "description"),
      memo: str(fd, "memo"),
      termsText: str(fd, "termsText"),
      notes: str(fd, "notes"),
      remindersEnabled: bool(fd, "remindersEnabled"),
      lines: p.lines,
      schedule: p.schedule.filter((s) => s.dueDate).map((s) => ({ label: s.label || "Payment", amountCents: s.amountCents, dueDate: parseYmd(s.dueDate) })),
    });
  } catch (e) {
    const m = errMsg(e);
    back(`/invoices/${id}`, "err", m.includes("Unique constraint") ? "That invoice number is already used." : m);
  }
  back(`/invoices/${id}`, "ok", "Saved");
}

export async function sendInvoiceAction(id: string) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  await db.invoice.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  try {
    await sendInvoice(id, u.email);
  } catch (e) {
    back(`/invoices/${id}`, "err", errMsg(e));
  }
  back(`/invoices/${id}`, "ok", "Invoice issued and emailed to the client. It is now locked.");
}

/** Issue without emailing (e.g. Brian sends the link himself, or a re-entered Houzz invoice). */
export async function markIssued(id: string) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const inv = await db.invoice.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  if (inv.status !== "DRAFT") back(`/invoices/${id}`, "err", "Already issued.");
  if (inv.totalCents <= 0) back(`/invoices/${id}`, "err", "Add at least one line with an amount first.");
  await ensureShareToken(id);
  await db.invoice.update({ where: { id }, data: { status: "SENT", sentAt: new Date(), sentVia: "Link" } });
  await audit(u.orgId, u.email, "invoice.issue_no_email", "invoice", id);
  back(`/invoices/${id}`, "ok", "Issued without email. Copy the client link to share it.");
}

export async function voidInvoice(id: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const inv = await db.invoice.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  const reason = str(fd, "reason") || "Voided";
  let copyId = "";
  try {
    if (bool(fd, "reissue")) {
      copyId = (await voidAndReissue(id, u.email, reason)).id;
    } else {
      if (inv.status === "DRAFT") {
        await db.invoice.delete({ where: { id } });
        await audit(u.orgId, u.email, "invoice.delete_draft", "invoice", id, { number: inv.number });
        redirect(`/projects/${inv.projectId}?ok=Draft deleted`);
      }
      const n = await db.payment.count({ where: { invoiceId: id } });
      if (n) throw new Error("This invoice has payments logged. Remove them before voiding.");
      await db.invoice.update({ where: { id }, data: { status: "VOID", voidedAt: new Date(), voidReason: reason, shareToken: null } });
      await audit(u.orgId, u.email, "invoice.void", "invoice", id, { reason });
    }
  } catch (e) {
    back(`/invoices/${id}`, "err", errMsg(e));
  }
  if (copyId) back(`/invoices/${copyId}`, "ok", "Original voided. This is the new draft; edit and send it.");
  back(`/invoices/${id}`, "ok", "Voided");
}

export async function revokeShareLink(id: string) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  await db.invoice.update({ where: { id, orgId: u.orgId }, data: { shareToken: randomToken(24) } });
  await audit(u.orgId, u.email, "invoice.share_link_rotated", "invoice", id);
  back(`/invoices/${id}`, "ok", "Old link revoked. A new private link was created.");
}

export async function toggleReminders(id: string) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const inv = await db.invoice.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  await db.invoice.update({ where: { id }, data: { remindersEnabled: !inv.remindersEnabled } });
  back(`/invoices/${id}`, "ok", inv.remindersEnabled ? "Reminders off" : "Reminders on");
}

export async function updateInvoiceNotes(id: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF", "BOOKKEEPER"]);
  await db.invoice.update({ where: { id, orgId: u.orgId }, data: { notes: str(fd, "notes") } });
  back(`/invoices/${id}`, "ok", "Notes saved");
}

// ------------------------------------------------------------------ payments

export async function logPaymentAction(invoiceId: string, fd: FormData) {
  const u = await requireStaff();
  await db.invoice.findFirstOrThrow({ where: { id: invoiceId, orgId: u.orgId } });
  const amount = cents(fd, "amount");
  try {
    if (!amount) throw new Error("Enter the amount received.");
    await logPayment({
      invoiceId,
      actor: u.email,
      actorUserId: u.id,
      amountCents: amount,
      receivedOn: date(fd, "receivedOn") ?? today(),
      method: (str(fd, "method") || "ACH") as "ACH",
      reference: str(fd, "reference"),
      notes: str(fd, "notes"),
      noticeId: opt(fd, "noticeId") ?? undefined,
      sendReceipt: bool(fd, "sendReceipt"),
    });
  } catch (e) {
    back(`/invoices/${invoiceId}`, "err", errMsg(e));
  }
  back(`/invoices/${invoiceId}`, "ok", "Payment logged. Balance and portal updated.");
}

export async function deletePayment(paymentId: string) {
  const u = await requireStaff(["OWNER", "BOOKKEEPER"]);
  const p = await db.payment.findFirstOrThrow({ where: { id: paymentId, orgId: u.orgId } });
  await db.payment.delete({ where: { id: paymentId } });
  await audit(u.orgId, u.email, "payment.delete", "payment", paymentId, { number: p.number, amountCents: p.amountCents, invoiceId: p.invoiceId });
  back(`/invoices/${p.invoiceId}`, "ok", `Payment ${p.number} removed (kept in the audit log).`);
}

export async function dismissNotice(noticeId: string) {
  const u = await requireStaff();
  const n = await db.paymentNotice.findFirstOrThrow({ where: { id: noticeId, invoice: { orgId: u.orgId } } });
  await db.paymentNotice.update({ where: { id: noticeId }, data: { status: "DISMISSED" } });
  back(`/invoices/${n.invoiceId}`, "ok", "Notice dismissed");
}

// ------------------------------------------------------------------ comments

export async function staffComment(docType: "invoice" | "estimate", docId: string, fd: FormData) {
  const u = await requireStaff();
  const body = str(fd, "body");
  const path = docType === "invoice" ? `/invoices/${docId}` : `/estimates/${docId}`;
  if (!body) back(path, "err", "Write a comment first.");
  await db.comment.create({ data: { docType, docId, authorType: "staff", authorName: u.name, body } });
  const doc =
    docType === "invoice"
      ? await db.invoice.findUniqueOrThrow({ where: { id: docId }, include: { client: true } }).then(async (d) => ({ number: d.number, client: d.client, link: `/i/${await ensureShareToken(d.id)}` }))
      : await db.estimate.findUniqueOrThrow({ where: { id: docId }, include: { project: { include: { client: true } } } }).then((d) => ({ number: d.number, client: d.project.client, link: d.shareToken ? `/e/${d.shareToken}` : "/portal" }));
  for (const to of [doc.client.primaryEmail, doc.client.secondaryEmail].filter(Boolean)) {
    await sendEmail({ to, subject: `New comment on ${doc.number}`, body: `${u.name} wrote:\n\n${body}\n\nReply here: ${appUrl(doc.link)}`, kind: "comment" });
  }
  back(path, "ok", "Comment posted and emailed to the client");
}

// ------------------------------------------------------------------ recurring

export async function createSeries(projectId: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const project = await db.project.findFirstOrThrow({ where: { id: projectId, orgId: u.orgId } });
  const amount = cents(fd, "amount");
  const start = date(fd, "startDate");
  if (!amount || !start) back(`/projects/${projectId}`, "err", "Amount and first invoice date are required.");
  const name = str(fd, "name") || "Design Phase";
  const s = await db.recurringSeries.create({
    data: {
      orgId: u.orgId,
      projectId: project.id,
      serviceId: opt(fd, "serviceId"),
      name,
      lineTemplate: str(fd, "lineTemplate") || `${name}, month {n} of {min} minimum`,
      amountCents: amount!,
      startDate: start!,
      nextIssueDate: start!,
      dayOfMonth: int(fd, "dayOfMonth", start!.getUTCDate()) || start!.getUTCDate(),
      termsDays: int(fd, "termsDays", 0),
      minimumMonths: Math.max(1, int(fd, "minimumMonths", 1)),
      endEvent: str(fd, "endEvent"),
      autoSend: bool(fd, "autoSend"),
    },
  });
  await audit(u.orgId, u.email, "series.create", "recurring_series", s.id);
  back(`/projects/${projectId}`, "ok", "Recurring billing set up. Use “Draft next invoice now” for the first one, or let the daily run draft it.");
}

export async function seriesAction(id: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const s = await db.recurringSeries.findFirstOrThrow({ where: { id, orgId: u.orgId } });
  const action = str(fd, "action");
  const path = `/projects/${s.projectId}`;
  if (action === "pause") {
    await db.recurringSeries.update({ where: { id }, data: { status: "PAUSED", pausedAt: date(fd, "on") ?? today() } });
  } else if (action === "resume") {
    // A suspension extends the schedule by the time it was paused.
    const pausedAt = s.pausedAt ?? today();
    const t = today();
    const months = Math.max(0, (t.getUTCFullYear() - pausedAt.getUTCFullYear()) * 12 + t.getUTCMonth() - pausedAt.getUTCMonth());
    await db.recurringSeries.update({
      where: { id },
      data: { status: "ACTIVE", pausedAt: null, nextIssueDate: addMonthsClamped(s.nextIssueDate, months, s.dayOfMonth) },
    });
  } else if (action === "end") {
    await db.recurringSeries.update({ where: { id }, data: { status: "ENDED", endedAt: date(fd, "on") ?? today() } });
  } else if (action === "draft_now") {
    const { runRecurring } = await import("@/lib/jobs");
    if (s.status !== "ACTIVE") back(path, "err", "Resume the series first.");
    const made = await runRecurring(s.nextIssueDate > today() ? s.nextIssueDate : today(), s.id);
    back(path, "ok", made.length ? `Drafted ${made.join(", ")}` : "Nothing to draft.");
  }
  await audit(u.orgId, u.email, `series.${action}`, "recurring_series", id);
  back(path, "ok", `Series ${action === "end" ? "ended" : action + "d"}`);
}
