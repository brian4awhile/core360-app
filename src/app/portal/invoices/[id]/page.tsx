import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClient } from "@/lib/auth";
import { loadInvoice } from "@/lib/ledger";
import { markInvoiceViewed } from "@/lib/views";
import InvoiceDocument from "@/components/InvoiceDocument";
import PayPanel from "@/components/PayPanel";
import Comments from "@/components/Comments";
import { clientComment, clientPaymentNotice } from "../../../actions/portal";

export const dynamic = "force-dynamic";

export default async function PortalInvoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const s = await requireClient();
  const { id } = await params;
  const sp = await searchParams;
  let inv = await loadInvoice(id);
  if (!inv || !s.clientIds.includes(inv.clientId) || inv.status === "DRAFT") notFound();
  await markInvoiceViewed(inv);
  inv = (await loadInvoice(id))!;
  return (
    <>
      <div className="portal-top"><b>{inv.org.name}</b><Link href="/portal">← All projects</Link></div>
      <div className="portal-main">
        <div className="doc-wrap">
          <InvoiceDocument inv={inv} payNow />
          <PayPanel inv={inv} sent={!!sp.sent} noticeAction={clientPaymentNotice.bind(null, inv.id, undefined)} />
        </div>
        <div style={{ marginTop: 18 }}><Comments docType="invoice" docId={inv.id} action={clientComment.bind(null, "i", inv.id, undefined)} /></div>
      </div>
    </>
  );
}
