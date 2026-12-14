import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { loadInvoice } from "@/lib/ledger";
import { markInvoiceViewed } from "@/lib/views";
import InvoiceDocument from "@/components/InvoiceDocument";
import PayPanel from "@/components/PayPanel";
import Comments from "@/components/Comments";
import { clientComment, clientPaymentNotice } from "../../actions/portal";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

// Private share link: works without sign-in for viewing and paying; can be revoked.
export default async function SharedInvoice({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ sent?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const row = await db.invoice.findUnique({ where: { shareToken: token } });
  if (!row || row.status === "DRAFT") notFound();
  await markInvoiceViewed(row);
  const inv = (await loadInvoice(row.id))!;
  return (
    <>
      <div className="portal-top"><b>{inv.org.name}</b><a href="/portal">Client portal</a></div>
      <div className="portal-main">
        <div className="doc-wrap">
          <InvoiceDocument inv={inv} payNow />
          <PayPanel inv={inv} sent={!!sp.sent} noticeAction={clientPaymentNotice.bind(null, inv.id, token)} />
        </div>
        <div style={{ marginTop: 18 }}><Comments docType="invoice" docId={inv.id} action={clientComment.bind(null, "i", inv.id, token)} /></div>
      </div>
    </>
  );
}
