import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadInvoice, estimateContractValue } from "@/lib/ledger";
import { Chip, Flash, Money } from "@/components/ui";
import InvoiceEditor from "@/components/InvoiceEditor";
import InvoiceDocument from "@/components/InvoiceDocument";
import Comments from "@/components/Comments";
import { formatDate, ymd, today } from "@/lib/dates";
import { appUrl } from "@/lib/email";
import { centsToInput } from "@/lib/money";
import {
  saveInvoice, sendInvoiceAction, markIssued, voidInvoice, revokeShareLink, toggleReminders,
  updateInvoiceNotes, logPaymentAction, deletePayment, dismissNotice, staffComment,
} from "../../../actions/billing";

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const u = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const inv = await loadInvoice(id);
  if (!inv || inv.orgId !== u.orgId) notFound();
  const canEdit = u.role !== "BOOKKEEPER";
  const header = (
    <>
      <p className="small"><Link href={`/projects/${inv.projectId}`}>← {inv.project.name}</Link></p>
      <h1>Invoice {inv.number} <Chip s={inv.displayStatus} /></h1>
      <Flash sp={sp} />
      {inv.replaces && <p className="small">Reissue of <Link href={`/invoices/${inv.replaces.id}`}>{inv.replaces.number}</Link> (void).</p>}
      {inv.reissues.length > 0 && <p className="small">Replaced by {inv.reissues.map((r) => <Link key={r.id} href={`/invoices/${r.id}`}>{r.number}</Link>)}.</p>}
    </>
  );

  if (inv.status === "DRAFT") {
    const services = await db.service.findMany({ where: { orgId: u.orgId, active: true }, orderBy: { code: "asc" } });
    const estimates = await db.estimate.findMany({ where: { projectId: inv.projectId, kind: "ESTIMATE", status: "APPROVED" } });
    const contractByEstimate: Record<string, number> = {};
    for (const e of estimates) contractByEstimate[e.id] = await estimateContractValue(e.id);
    return (
      <>
        {header}
        <form className="card" action={saveInvoice.bind(null, inv.id)}>
          <div className="grid4">
            <div className="field"><label>Invoice number</label><input name="number" defaultValue={inv.number} required /></div>
            <div className="field"><label>Invoice date</label><input type="date" name="issueDate" defaultValue={ymd(inv.issueDate)} /></div>
            <div className="field"><label>Terms (days)</label><input name="termsDays" defaultValue={inv.termsDays} /></div>
            <div className="field"><label>Service</label>
              <select name="serviceId" defaultValue={inv.serviceId ?? ""}><option value="">—</option>{services.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select>
            </div>
          </div>
          <div className="field"><label>Description (shown under the title, optional)</label><input name="description" defaultValue={inv.description} /></div>
          <InvoiceEditor
            lines={inv.lines.map((l) => ({
              groupHeader: l.groupHeader, description: l.description, basis: l.basis,
              percent: l.percentBps != null ? String(l.percentBps / 100) : "",
              quantity: l.quantity != null ? String(l.quantity) : "",
              rate: centsToInput(l.rateCents), amount: centsToInput(l.amountCents), taxable: l.taxable,
            }))}
            schedule={inv.schedule.map((s) => ({ label: s.label, amount: centsToInput(s.amountCents), dueDate: ymd(s.dueDate) }))}
            contractByEstimate={contractByEstimate}
            estimateId={inv.estimateId ?? ""}
            issueDate={ymd(inv.issueDate)}
            termsDays={inv.termsDays}
            taxRateBps={inv.taxRateBps}
            estimates={estimates.map((e) => ({ id: e.id, label: `${e.number} · ${e.title}` }))}
          />
          <div className="grid2">
            <div className="field"><label>Terms and conditions</label><textarea name="termsText" defaultValue={inv.termsText} /></div>
            <div className="field"><label>Memo (shown to client)</label><textarea name="memo" defaultValue={inv.memo} /></div>
          </div>
          <div className="field"><label>Private notes (staff only)</label><textarea name="notes" defaultValue={inv.notes} /></div>
          <label><input type="checkbox" name="remindersEnabled" defaultChecked={inv.remindersEnabled} /> Send automatic payment reminders</label>
          <p className="actions"><button type="submit">Save draft</button> <Link href={`/invoices/${inv.id}/preview`}>Preview as client</Link></p>
        </form>
        {canEdit && (
          <div className="card actions">
            <form action={sendInvoiceAction.bind(null, inv.id)}><button>Issue and email to client</button></form>
            <form action={markIssued.bind(null, inv.id)}><button className="secondary">Issue without email</button></form>
            <span className="small muted">Save first. Once issued, lines and schedule lock.</span>
            <span className="spacer" />
            <form action={voidInvoice.bind(null, inv.id)}><button className="danger small">Delete draft</button></form>
          </div>
        )}
      </>
    );
  }

  const link = inv.shareToken ? appUrl(`/i/${inv.shareToken}`) : null;
  const pendingNotices = inv.notices.filter((n) => n.status === "PENDING");
  return (
    <>
      {header}
      <div className="card small">
        <div className="row">
          <div>Sent {formatDate(inv.sentAt)}{inv.sentVia ? ` via ${inv.sentVia}` : ""} · Viewed {inv.viewedAt ? formatDate(inv.viewedAt) : "not yet"} · Reminders {inv.remindersEnabled ? "on" : "off"}</div>
          <span className="spacer" />
          {link && <span>Client link: <a href={link}>{link}</a></span>}
        </div>
        {canEdit && inv.status !== "VOID" && (
          <div className="actions" style={{ marginTop: 10 }}>
            <form action={sendInvoiceAction.bind(null, inv.id)}><button className="secondary small">Email again</button></form>
            <form action={toggleReminders.bind(null, inv.id)}><button className="secondary small">Turn reminders {inv.remindersEnabled ? "off" : "on"}</button></form>
            <form action={revokeShareLink.bind(null, inv.id)}><button className="secondary small">Revoke link and make a new one</button></form>
          </div>
        )}
      </div>

      {pendingNotices.map((n) => (
        <div key={n.id} className="flash warn">
          Client says they sent <Money c={n.amountCents} /> by {n.method} on {formatDate(n.sentOn)}. Log it below once it lands, or{" "}
          <form action={dismissNotice.bind(null, n.id)} style={{ display: "inline" }}><button className="secondary small">dismiss</button></form>
        </div>
      ))}

      {inv.status !== "VOID" && inv.balanceCents > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Log a payment</h2>
          <form action={logPaymentAction.bind(null, inv.id)} className="grid4">
            <div className="field"><label>Amount ($)</label><input name="amount" defaultValue={centsToInput(pendingNotices[0]?.amountCents ?? ((open) => (open ? open.amountCents - open.paidCents : inv.balanceCents))(inv.scheduleView.find((s) => s.status !== "Paid")))} required /></div>
            <div className="field"><label>Date received</label><input type="date" name="receivedOn" defaultValue={ymd(today())} /></div>
            <div className="field"><label>Method</label><select name="method">{["ACH", "WIRE", "CHECK", "CASH", "CARD", "OTHER"].map((m) => <option key={m}>{m}</option>)}</select></div>
            <div className="field"><label>Bank reference / check no.</label><input name="reference" /></div>
            <div className="field" style={{ gridColumn: "span 2" }}><label>Notes</label><input name="notes" /></div>
            {pendingNotices[0] && <input type="hidden" name="noticeId" value={pendingNotices[0].id} />}
            <div className="field"><label>&nbsp;</label><label><input type="checkbox" name="sendReceipt" defaultChecked /> Email a receipt</label></div>
            <div className="field"><label>&nbsp;</label><button>Log payment</button></div>
          </form>
        </div>
      )}

      {inv.payments.length > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Payments</h2>
          <table><tbody>
            {inv.payments.map((p) => (
              <tr key={p.id}>
                <td>{p.number}</td><td>{formatDate(p.receivedOn)}</td><td>{p.method}</td><td>{p.reference}</td><td>{p.notes}</td>
                <td className="num"><Money c={p.amountCents} /></td>
                <td>{(u.role === "OWNER" || u.role === "BOOKKEEPER") && <form action={deletePayment.bind(null, p.id)}><button className="danger small">Remove</button></form>}</td>
              </tr>
            ))}
          </tbody></table>
        </div>
      )}

      <InvoiceDocument inv={inv} />

      <div className="card" style={{ marginTop: 18 }}>
        <form action={updateInvoiceNotes.bind(null, inv.id)}>
          <label>Private notes (staff only)</label>
          <textarea name="notes" defaultValue={inv.notes} />
          <button className="secondary small" style={{ marginTop: 6 }}>Save notes</button>
        </form>
      </div>

      {canEdit && inv.status !== "VOID" && (
        <details className="card">
          <summary>Void this invoice</summary>
          <p className="small muted">Issued invoices can&apos;t be edited. Void keeps the record; “void and reissue” copies it into a new draft you can correct and send. Remove any logged payments first.</p>
          <form action={voidInvoice.bind(null, inv.id)} className="row">
            <input name="reason" placeholder="Reason" style={{ maxWidth: 320 }} />
            <label><input type="checkbox" name="reissue" defaultChecked /> Reissue as a new draft</label>
            <button className="danger">Void</button>
          </form>
        </details>
      )}
      <Comments docType="invoice" docId={inv.id} action={staffComment.bind(null, "invoice", inv.id)} />
    </>
  );
}
