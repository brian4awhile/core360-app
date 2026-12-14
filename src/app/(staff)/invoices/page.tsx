import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { listInvoices } from "@/lib/ledger";
import { Chip, Money } from "@/components/ui";
import { formatDate } from "@/lib/dates";

export default async function Invoices({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const u = await requireStaff();
  const sp = await searchParams;
  let rows = await listInvoices({ orgId: u.orgId });
  if (sp.s) rows = rows.filter((r) => r.displayStatus === sp.s);
  const filters = ["Draft", "Sent", "Viewed", "Partly paid", "Overdue", "Paid", "Void"];
  return (
    <>
      <h1>Invoices</h1>
      <p className="actions small">
        <Link href="/invoices">All</Link>
        {filters.map((f) => <Link key={f} href={`/invoices?s=${encodeURIComponent(f)}`}>{f}</Link>)}
      </p>
      <div className="card">
        <table>
          <thead><tr><th>Invoice</th><th>Project</th><th>Date</th><th>Status</th><th className="num">Total</th><th className="num">Paid</th><th className="num">Balance</th></tr></thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id}>
                <td><Link href={`/invoices/${i.id}`}>{i.number}</Link></td>
                <td><Link href={`/projects/${i.projectId}`}>{i.project.name}</Link></td>
                <td>{formatDate(i.issueDate)}</td>
                <td><Chip s={i.displayStatus} /></td>
                <td className="num"><Money c={i.totalCents} /></td>
                <td className="num"><Money c={i.paidCents} /></td>
                <td className="num"><Money c={i.balanceCents} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
