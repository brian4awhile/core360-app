import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { listInvoices } from "@/lib/ledger";
import { Chip, Money } from "@/components/ui";
import { formatDate } from "@/lib/dates";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireStaff();
  const sp = await searchParams;
  const invoices = await listInvoices({ orgId: user.orgId, status: { in: ["SENT", "VIEWED"] } });
  const open = invoices.filter((i) => i.balanceCents > 0);
  const overdue = open.filter((i) => i.displayStatus === "Overdue");
  const drafts = await db.invoice.findMany({
    where: { orgId: user.orgId, status: "DRAFT" },
    include: { project: true },
    orderBy: { issueDate: "asc" },
  });
  const notices = await db.paymentNotice.findMany({
    where: { status: "PENDING", invoice: { orgId: user.orgId } },
    include: { invoice: { include: { project: true } } },
  });
  const flagged = await db.project.findMany({ where: { orgId: user.orgId, lateFlaggedAt: { not: null } } });
  const recent = await db.payment.findMany({
    where: { orgId: user.orgId },
    include: { invoice: { include: { project: true } } },
    orderBy: { receivedOn: "desc" },
    take: 8,
  });
  return (
    <>
      {sp.denied && <div className="flash err">Your role can&apos;t open that page.</div>}
      <h1>Dashboard</h1>
      <div className="stats">
        <div className="stat"><div className="k">Open balance</div><div className="v"><Money c={open.reduce((s, i) => s + i.balanceCents, 0)} /></div></div>
        <div className="stat"><div className="k">Overdue</div><div className="v"><Money c={overdue.reduce((s, i) => s + i.balanceCents, 0)} /></div></div>
        <div className="stat"><div className="k">Open invoices</div><div className="v">{open.length}</div></div>
        <div className="stat"><div className="k">Drafts to review</div><div className="v">{drafts.length}</div></div>
      </div>
      {notices.length > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Clients say they&apos;ve sent payment</h2>
          <table><tbody>
            {notices.map((n) => (
              <tr key={n.id}>
                <td><Link href={`/invoices/${n.invoiceId}`}>{n.invoice.number}</Link> · {n.invoice.project.name}</td>
                <td className="num"><Money c={n.amountCents} /></td>
                <td>{n.method}, sent {formatDate(n.sentOn)}</td>
                <td><Chip s="PENDING" /> confirm when it lands</td>
              </tr>
            ))}
          </tbody></table>
        </div>
      )}
      {flagged.length > 0 && (
        <div className="flash warn">
          Late-payment flag (over 30 days past due): {flagged.map((p, i) => (
            <span key={p.id}>{i > 0 && ", "}<Link href={`/projects/${p.id}`}>{p.name}</Link></span>
          ))}
        </div>
      )}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Open invoices</h2>
        {open.length === 0 ? <p className="muted">Nothing outstanding.</p> : (
          <table>
            <thead><tr><th>Invoice</th><th>Project</th><th>Next due</th><th>Status</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {open.map((i) => (
                <tr key={i.id}>
                  <td><Link href={`/invoices/${i.id}`}>{i.number}</Link></td>
                  <td>{i.project.name}</td>
                  <td>{formatDate(i.oldestDue)}</td>
                  <td><Chip s={i.displayStatus} /></td>
                  <td className="num"><Money c={i.balanceCents} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {drafts.length > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Drafts</h2>
          <table><tbody>
            {drafts.map((d) => (
              <tr key={d.id}><td><Link href={`/invoices/${d.id}`}>{d.number}</Link></td><td>{d.project.name}</td><td>{formatDate(d.issueDate)}</td><td className="num"><Money c={d.totalCents} /></td></tr>
            ))}
          </tbody></table>
        </div>
      )}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Recent payments</h2>
        {recent.length === 0 ? <p className="muted">No payments logged yet.</p> : (
          <table><tbody>
            {recent.map((p) => (
              <tr key={p.id}><td>{formatDate(p.receivedOn)}</td><td><Link href={`/invoices/${p.invoiceId}`}>{p.invoice.number}</Link> · {p.invoice.project.name}</td><td>{p.method}</td><td className="num"><Money c={p.amountCents} /></td></tr>
            ))}
          </tbody></table>
        )}
      </div>
    </>
  );
}
