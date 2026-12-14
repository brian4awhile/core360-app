"use server";

// Client-side actions. Access is either a signed-in client session that owns
// the document, or the document's private share token.

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getClientSession, requestIp } from "@/lib/auth";
import { str, date, cents } from "@/lib/form";
import { today } from "@/lib/dates";
import { audit } from "@/lib/audit";
import { appUrl, notifyStaff } from "@/lib/email";
import { formatCents } from "@/lib/money";

async function invoiceAccess(id: string, token?: string) {
  const inv = await db.invoice.findUnique({ where: { id }, include: { client: true, project: true } });
  if (!inv || inv.status === "DRAFT") throw new Error("Not found");
  if (token && inv.shareToken === token) return { inv, who: inv.client.primaryEmail || "client" };
  const s = await getClientSession();
  if (s && s.clientIds.includes(inv.clientId)) return { inv, who: s.email };
  throw new Error("Not allowed");
}

async function estimateAccess(id: string, token?: string) {
  const e = await db.estimate.findUnique({ where: { id }, include: { project: { include: { client: true } } } });
  if (!e || e.status === "DRAFT") throw new Error("Not found");
  if (token && e.shareToken === token) return { e, who: e.project.client.primaryEmail || "client" };
  const s = await getClientSession();
  if (s && s.clientIds.includes(e.project.clientId)) return { e, who: s.email };
  throw new Error("Not allowed");
}

const backTo = (token: string | undefined, kind: "i" | "e", id: string) => (token ? `/${kind}/${token}` : `/portal/${kind === "i" ? "invoices" : "estimates"}/${id}`);

export async function clientComment(kind: "i" | "e", id: string, token: string | undefined, fd: FormData) {
  const body = str(fd, "body");
  const { who, orgId, number, staffPath } =
    kind === "i"
      ? await invoiceAccess(id, token).then(({ inv, who }) => ({ who, orgId: inv.orgId, number: inv.number, staffPath: `/invoices/${inv.id}` }))
      : await estimateAccess(id, token).then(({ e, who }) => ({ who, orgId: e.orgId, number: e.number, staffPath: `/estimates/${e.id}` }));
  if (body) {
    await db.comment.create({ data: { docType: kind === "i" ? "invoice" : "estimate", docId: id, authorType: "client", authorName: who, body } });
    await notifyStaff(orgId, `Client comment on ${number}`, `${who} wrote:\n\n${body}\n\n${appUrl(staffPath)}`);
  }
  redirect(`${backTo(token, kind, id)}#comments`);
}

export async function clientPaymentNotice(id: string, token: string | undefined, fd: FormData) {
  const { inv, who } = await invoiceAccess(id, token);
  const amount = cents(fd, "amount");
  if (amount && amount > 0) {
    await db.paymentNotice.create({
      data: { invoiceId: inv.id, amountCents: amount, sentOn: date(fd, "sentOn") ?? today(), method: str(fd, "method") || "ACH" },
    });
    await audit(inv.orgId, `client:${who}`, "payment_notice.create", "invoice", inv.id, { amountCents: amount });
    await notifyStaff(
      inv.orgId,
      `Client reports payment sent: ${inv.number}`,
      `${who} says they sent ${formatCents(amount)} (${str(fd, "method") || "ACH"}) for ${inv.number}, ${inv.project.name}. Log it when it lands: ${appUrl(`/invoices/${inv.id}`)}`,
    );
  }
  redirect(`${backTo(token, "i", id)}?sent=1`);
}

export async function clientApproveEstimate(id: string, token: string | undefined, fd: FormData) {
  const { e, who } = await estimateAccess(id, token);
  const name = str(fd, "typedName");
  if (e.status !== "SENT" || !name || fd.get("agree") !== "on") redirect(`${backTo(token, "e", id)}?err=1`);
  const ip = await requestIp();
  await db.estimate.update({ where: { id }, data: { status: "APPROVED", approvedAt: new Date(), approvedByName: name, approvedIp: ip } });
  await audit(e.orgId, `client:${who}`, "estimate.approve", "estimate", id, { typedName: name, ip });
  await notifyStaff(e.orgId, `Approved: ${e.number} (${e.project.name})`, `${name} approved ${e.title} on the portal. ${appUrl(`/estimates/${id}`)}`);
  redirect(`${backTo(token, "e", id)}?approved=1`);
}
