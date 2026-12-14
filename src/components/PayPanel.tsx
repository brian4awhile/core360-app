// Right-hand panel on the client's invoice page: total due, PDF, and ACH
// instructions (Phase 1). Bank details are decrypted only here, on a page
// addressed to this client.

import type { InvoiceView } from "@/lib/ledger";
import { openBankDetails } from "@/lib/bank";
import { Money } from "./ui";
import PrintButton from "./PrintButton";
import { ymd, today } from "@/lib/dates";

export default function PayPanel({ inv, noticeAction, sent }: { inv: InvoiceView; noticeAction?: (fd: FormData) => Promise<void>; sent?: boolean }) {
  const bank = openBankDetails(inv.org.bankDetailsCipher);
  const open = inv.status !== "VOID" && inv.balanceCents > 0;
  const pending = inv.notices.find((n) => n.status === "PENDING");
  return (
    <aside className="panel" id="pay">
      <div className="muted small">Total due</div>
      <div className="due"><Money c={inv.status === "VOID" ? 0 : inv.balanceCents} /></div>
      <div className="small muted">of <Money c={inv.totalCents} /></div>
      <div className="actions" style={{ margin: "12px 0" }}>
        <PrintButton />
        <a className="btn secondary small" href="#comments">Comment</a>
      </div>
      {inv.status === "VOID" ? (
        <div className="flash warn small">This invoice was voided and replaced. No payment is due on it.</div>
      ) : !open ? (
        <div className="flash ok small">Paid in full. Thank you.</div>
      ) : (
        <>
          <h3>Pay by bank transfer (ACH)</h3>
          {bank ? (
            <dl className="bankbox">
              <dt>Bank</dt><dd>{bank.bankName}</dd>
              <dt>Account name</dt><dd>{bank.accountName}</dd>
              <dt>Routing number</dt><dd>{bank.routingNumber}</dd>
              <dt>Account number</dt><dd>{bank.accountNumber}</dd>
              <dt>Reference</dt><dd>{inv.number}</dd>
            </dl>
          ) : (
            <p className="small muted">Payment instructions will be provided by {inv.org.name}.</p>
          )}
          {inv.org.checkPayee && (
            <p className="small">Or mail a check payable to <b>{inv.org.checkPayee}</b>{inv.org.checkMailingAddress ? <> at {inv.org.checkMailingAddress}</> : null}. Write {inv.number} on the memo line.</p>
          )}
          <p className="small muted">Bank details never change by email. Call {inv.org.phone || inv.org.name} to confirm before sending.</p>
          {sent || pending ? (
            <div className="flash ok small">Thanks, we&apos;ve noted your payment. It will show as paid once it lands.</div>
          ) : noticeAction ? (
            <details>
              <summary className="small">I&apos;ve sent payment</summary>
              <form action={noticeAction}>
                <div className="field"><label>Amount</label><input name="amount" defaultValue={(inv.balanceCents / 100).toFixed(2)} /></div>
                <div className="field"><label>Date sent</label><input name="sentOn" type="date" defaultValue={ymd(today())} /></div>
                <div className="field"><label>Method</label><select name="method"><option>ACH</option><option>Wire</option><option>Check</option></select></div>
                <button type="submit" className="small">Let SENERGY360 know</button>
              </form>
            </details>
          ) : null}
        </>
      )}
    </aside>
  );
}
