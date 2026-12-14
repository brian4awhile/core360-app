import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { loadInvoice } from "@/lib/ledger";
import InvoiceDocument from "@/components/InvoiceDocument";
import PayPanel from "@/components/PayPanel";

export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireStaff();
  const { id } = await params;
  const inv = await loadInvoice(id);
  if (!inv || inv.orgId !== u.orgId) notFound();
  return (
    <>
      <p className="small no-print"><Link href={`/invoices/${id}`}>← Back to invoice</Link> · Preview of what the client sees</p>
      <div className="doc-wrap">
        <InvoiceDocument inv={inv} payNow />
        <PayPanel inv={inv} />
      </div>
    </>
  );
}
