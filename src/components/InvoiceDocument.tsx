// The client-facing invoice, laid out like SENERGY360's Houzz Pro invoice
// (company block, bill-to, project title bar, line items with group headers and
// billing basis, totals, payment cards, terms, memo). Used by staff preview,
// the client portal and the private share link.

import type { InvoiceView } from "@/lib/ledger";
import { basisLabel } from "@/lib/billing";
import { formatDate } from "@/lib/dates";
import { Chip, Money, clientName } from "./ui";

export default function InvoiceDocument({ inv, payNow }: { inv: InvoiceView; payNow?: boolean }) {
  const o = inv.org;
  const c = inv.client;
  let lastGroup = "";
  return (
    <div className="doc">
      <div className="head">
        <div className="co">
          {o.logoUrl ? <img src={o.logoUrl} alt={o.name} /> : <div style={{ fontWeight: 800, fontSize: 20, letterSpacing: 1 }}>{o.name}</div>}
          <div><b>{o.legalName || o.name}</b></div>
          {o.contactName && <div>{o.contactName}</div>}
          {o.phone && <div>{o.phone}</div>}
          {(o.city || o.state) && <div>{[o.city, o.state].filter(Boolean).join(", ")} {o.postalCode}</div>}
          {o.licenseNumber && <div>License {o.licenseNumber}</div>}
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="muted">Invoice :</div>
          <div><b>{clientName(c)}</b></div>
          <div>{inv.project.name}</div>
          {c.primaryEmail && <div>{c.primaryEmail}</div>}
          {c.primaryPhone && <div>{c.primaryPhone}</div>}
        </div>
      </div>

      <div className="titlebar">
        <div className="pname">{inv.project.name}</div>
        <div style={{ textAlign: "right" }}>
          <div><b>{inv.number}</b> {inv.displayStatus === "Void" && <Chip s="Void" />}</div>
          <div className="muted small">Invoice date {formatDate(inv.issueDate)}</div>
        </div>
      </div>
      {inv.description && <p>{inv.description}</p>}

      <table>
        <thead><tr><th>Description</th><th className="num">Total</th></tr></thead>
        <tbody>
          {inv.lines.map((l) => {
            const showGroup = l.groupHeader && l.groupHeader !== lastGroup;
            lastGroup = l.groupHeader || lastGroup;
            const basis = basisLabel({ basis: l.basis, percentBps: l.percentBps, quantity: l.quantity ? Number(l.quantity) : null, rateCents: l.rateCents });
            return [
              showGroup ? (
                <tr key={`${l.id}-g`}><td colSpan={2} className="group">{l.groupHeader}</td></tr>
              ) : null,
              <tr key={l.id}>
                <td>
                  <div style={{ whiteSpace: "pre-wrap" }}>{l.description}</div>
                  {basis && <div className="basis">{basis}</div>}
                </td>
                <td className="num"><Money c={l.amountCents} /></td>
              </tr>,
            ];
          })}
        </tbody>
      </table>

      <table className="totals">
        <tbody>
          <tr><td>Subtotal</td><td className="num"><Money c={inv.subtotalCents} /></td></tr>
          <tr><td>Tax</td><td className="num"><Money c={inv.taxCents} /></td></tr>
          <tr className="grand"><td>Total</td><td className="num"><Money c={inv.totalCents} /></td></tr>
          <tr><td>Amount Paid</td><td className="num"><Money c={inv.paidCents} /></td></tr>
          <tr className="grand"><td>Balance Due</td><td className="num"><Money c={inv.status === "VOID" ? 0 : inv.balanceCents} /></td></tr>
        </tbody>
      </table>

      <h3>Payments</h3>
      {inv.schedule.map((s, i) => {
        const st = inv.scheduleView[i];
        return (
          <div className="paycard" key={s.id}>
            <div>
              <b>{s.label}</b> <span className="muted">· due {formatDate(s.dueDate)}</span>
              {st.paidCents > 0 && st.status !== "Paid" && <span className="muted small"> · <Money c={st.paidCents} /> received</span>}
            </div>
            <div className="actions">
              <Money c={s.amountCents} /> <Chip s={st.status} />
              {payNow && st.status !== "Paid" && inv.status !== "VOID" && <a className="btn small no-print" href="#pay">Pay Now</a>}
            </div>
          </div>
        );
      })}

      {inv.payments.length > 0 && (
        <>
          <h3>Payment history</h3>
          <table><tbody>
            {inv.payments.map((p) => (
              <tr key={p.id}><td>{formatDate(p.receivedOn)}</td><td>{p.method}{p.reference ? ` · ${p.reference}` : ""}</td><td className="num"><Money c={p.amountCents} /></td></tr>
            ))}
          </tbody></table>
        </>
      )}

      {inv.termsText && (<><h3>Terms and Conditions</h3><div className="small" style={{ whiteSpace: "pre-wrap" }}>{inv.termsText}</div></>)}
      {inv.memo && (<><h3>Memo</h3><div className="small" style={{ whiteSpace: "pre-wrap" }}>{inv.memo}</div></>)}
      <p className="small muted" style={{ marginTop: 24 }}>
        {o.name} will never change bank details by email.{o.phone ? ` Call ${o.phone} to confirm any change.` : ""}
      </p>
    </div>
  );
}
