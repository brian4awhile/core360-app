import type { Estimate, EstimateLine, Organization, Project, Client } from "@prisma/client";
import { formatDate } from "@/lib/dates";
import { Chip, Money, clientName } from "./ui";

export default function EstimateDocument({ e }: { e: Estimate & { lines: EstimateLine[]; org: Organization; project: Project & { client: Client } } }) {
  let lastGroup = "";
  return (
    <div className="doc">
      <div className="head">
        <div className="co">
          {e.org.logoUrl ? <img src={e.org.logoUrl} alt={e.org.name} /> : <div style={{ fontWeight: 800, fontSize: 20 }}>{e.org.name}</div>}
          <div><b>{e.org.legalName || e.org.name}</b></div>
          {e.org.phone && <div>{e.org.phone}</div>}
          {e.org.licenseNumber && <div>License {e.org.licenseNumber}</div>}
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="muted">{e.kind === "CHANGE_ORDER" ? "Change order" : "Estimate"} for :</div>
          <div><b>{clientName(e.project.client)}</b></div>
          <div>{e.project.name}</div>
        </div>
      </div>
      <div className="titlebar">
        <div className="pname">{e.title}</div>
        <div style={{ textAlign: "right" }}><b>{e.number}</b> <Chip s={e.status} /><div className="muted small">{formatDate(e.sentAt ?? e.createdAt)}</div></div>
      </div>
      <table>
        <thead><tr><th>Description</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Total</th></tr></thead>
        <tbody>
          {e.lines.map((l) => {
            const g = l.groupHeader && l.groupHeader !== lastGroup;
            lastGroup = l.groupHeader || lastGroup;
            return [
              g ? <tr key={`${l.id}g`}><td colSpan={4} className="group">{l.groupHeader}</td></tr> : null,
              <tr key={l.id}>
                <td style={{ whiteSpace: "pre-wrap" }}>{l.description}</td>
                <td className="num">{String(l.quantity)} {l.unit !== "lump sum" ? l.unit : ""}</td>
                <td className="num"><Money c={l.rateCents} /></td>
                <td className="num"><Money c={l.amountCents} /></td>
              </tr>,
            ];
          })}
        </tbody>
      </table>
      <table className="totals"><tbody><tr className="grand"><td>Total</td><td className="num"><Money c={e.totalCents} /></td></tr></tbody></table>
      {e.paymentSplit && <p>Payment schedule: {e.paymentSplit} (percent of the total, billed by phase).</p>}
      {e.termsText && (<><h3>Terms</h3><div className="small" style={{ whiteSpace: "pre-wrap" }}>{e.termsText}</div></>)}
      {e.memo && (<><h3>Memo</h3><div className="small" style={{ whiteSpace: "pre-wrap" }}>{e.memo}</div></>)}
      {e.status === "APPROVED" && <p className="flash ok small">Approved by {e.approvedByName} on {formatDate(e.approvedAt)}.</p>}
    </div>
  );
}
