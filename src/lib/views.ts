import { db } from "./db";
import { notifyStaff, appUrl } from "./email";

/** First time a client opens an issued invoice: mark viewed and tell staff. */
export async function markInvoiceViewed(inv: { id: string; orgId: string; number: string; status: string; viewedAt: Date | null }) {
  if (inv.viewedAt || inv.status === "DRAFT" || inv.status === "VOID") return;
  await db.invoice.update({ where: { id: inv.id }, data: { viewedAt: new Date(), status: inv.status === "SENT" ? "VIEWED" : undefined } });
  await notifyStaff(inv.orgId, `Viewed: ${inv.number}`, `The client opened invoice ${inv.number}. ${appUrl(`/invoices/${inv.id}`)}`);
}

export async function markEstimateViewed(e: { id: string; viewedAt: Date | null; status: string }) {
  if (e.viewedAt || e.status === "DRAFT") return;
  await db.estimate.update({ where: { id: e.id }, data: { viewedAt: new Date() } });
}
