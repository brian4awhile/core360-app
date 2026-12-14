import Link from "next/link";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { listInvoices } from "@/lib/ledger";
import { Chip, Money } from "@/components/ui";
import { formatDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Portal() {
  const s = await requireClient();
  const org = await db.organization.findFirst();
  const projects = await db.project.findMany({ where: { clientId: { in: s.clientIds } }, orderBy: { createdAt: "asc" } });
  const invoices = (await listInvoices({ clientId: { in: s.clientIds }, status: { not: "DRAFT" } })).filter((i) => i.status !== "VOID");
  const estimates = await db.estimate.findMany({ where: { project: { clientId: { in: s.clientIds } }, status: { not: "DRAFT" } }, include: { project: true }, orderBy: { createdAt: "desc" } });
  const payments = await db.payment.findMany({ where: { invoice: { clientId: { in: s.clientIds } } }, include: { invoice: true }, orderBy: { receivedOn: "desc" } });
  const open = invoices.filter((i) => i.balanceCents > 0);
  return (
    <>
      <div className="portal-top">
        <b>{org?.name ?? "SENERGY360"} client portal</b>
        <form action="/auth/logout?a=client" method="post"><button className="secondary small">Sign out</button></form>
      </div>
      <div className="portal-main">
        <div className="stats">
          <div className="stat"><div className="k">Open balance</div><div className="v"><Money c={open.reduce((a, i) => a + i.balanceCents, 0)} /></div></div>
          <div className="stat"><div className="k">Next due</div><div className="v small">{formatDate(open.map((i) => i.oldestDue).filter(Boolean).sort((a, b) => a!.getTime() - b!.getTime())[0]) || "—"}</div></div>
          <div className="stat"><div className="k">Projects</div><div className="v">{projects.length}</div></div>
          <div className="stat"><div className="k">Paid to date</div><div className="v"><Money c={payments.reduce((a, p) => a + p.amountCents, 0)} /></div></div>
        </div>
        {projects.map((p) => {
          const pi = invoices.filter((i) => i.projectId === p.id);
          const pe = estimates.filter((e) => e.projectId === p.id);
          return (
            <div className="card" key={p.id}>
              <h2 style={{ marginTop: 0 }}>{p.name}</h2>
              {pe.length > 0 && (
                <>
                  <h3>Estimates</h3>
                  <table><tbody>{pe.map((e) => (
                    <tr key={e.id}><td><Link href={`/portal/estimates/${e.id}`}>{e.number}</Link> {e.title}</td><td><Chip s={e.status} /></td><td className="num"><Money c={e.totalCents} /></td></tr>
                  ))}</tbody></table>
                </>
              )}
              <h3>Invoices</h3>
              {pi.length === 0 ? <p className="muted small">No invoices yet.</p> : (
                <table>
                  <thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th className="num">Total</th><th className="num">Balance</th></tr></thead>
                  <tbody>{pi.map((i) => (
                    <tr key={i.id}><td><Link href={`/portal/invoices/${i.id}`}>{i.number}</Link></td><td>{formatDate(i.issueDate)}</td><td><Chip s={i.displayStatus} /></td><td className="num"><Money c={i.totalCents} /></td><td className="num"><Money c={i.balanceCents} /></td></tr>
                  ))}</tbody>
                </table>
              )}
            </div>
          );
        })}
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Payment history</h2>
          {payments.length === 0 ? <p className="muted small">No payments yet.</p> : (
            <table><tbody>{payments.map((p) => (
              <tr key={p.id}><td>{formatDate(p.receivedOn)}</td><td>{p.invoice.number}</td><td>{p.method}</td><td className="num"><Money c={p.amountCents} /></td></tr>
            ))}</tbody></table>
          )}
        </div>
      </div>
    </>
  );
}
