import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { Chip, Flash, Money } from "@/components/ui";
import EstimateEditor from "@/components/EstimateEditor";
import Comments from "@/components/Comments";
import { formatDate, ymd, today } from "@/lib/dates";
import { appUrl } from "@/lib/email";
import { estimateContractValue } from "@/lib/ledger";
import { parseSplit } from "@/lib/billing";
import { saveEstimate, sendEstimate, approveEstimateManually, setEstimateStatus, invoiceFromEstimate, newEstimate, staffComment } from "../../../actions/billing";

export default async function EstimatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const u = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const e = await db.estimate.findFirst({
    where: { id, orgId: u.orgId },
    include: { lines: { orderBy: { sort: "asc" } }, project: true, parent: true, changeOrders: true, invoices: { where: { status: { not: "VOID" } } } },
  });
  if (!e) notFound();
  const services = await db.service.findMany({ where: { orgId: u.orgId, active: true }, orderBy: { code: "asc" } });
  const draft = e.status === "DRAFT";
  const contract = await estimateContractValue(e.id);
  const billed = e.invoices.filter((i) => i.status !== "DRAFT").reduce((s, i) => s + i.totalCents, 0);
  const split = parseSplit(e.paymentSplit);
  const nextPct = split[e.invoices.length] ?? "";
  return (
    <>
      <p className="small"><Link href={`/projects/${e.projectId}`}>← {e.project.name}</Link></p>
      <h1>{e.kind === "CHANGE_ORDER" ? "Change order" : "Estimate"} {e.number} <Chip s={e.status} /> <span className="muted small">v{e.version}</span></h1>
      {e.parent && <p>Change order to <Link href={`/estimates/${e.parent.id}`}>{e.parent.number}</Link>. Once approved it adds to that estimate&apos;s contract value.</p>}
      <Flash sp={sp} />
      {e.status === "APPROVED" && (
        <div className="stats">
          <div className="stat"><div className="k">Contract value (incl. change orders)</div><div className="v"><Money c={contract} /></div></div>
          <div className="stat"><div className="k">Billed to date</div><div className="v"><Money c={billed} /></div></div>
          <div className="stat"><div className="k">Remaining</div><div className="v"><Money c={contract - billed} /></div></div>
          <div className="stat"><div className="k">Approved</div><div className="v small">{formatDate(e.approvedAt)}<br />{e.approvedByName}</div></div>
        </div>
      )}
      <form className="card" action={saveEstimate.bind(null, e.id)}>
        <fieldset disabled={!draft} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="grid3">
            <div className="field"><label>Title</label><input name="title" defaultValue={e.title} /></div>
            <div className="field"><label>Service</label>
              <select name="serviceId" defaultValue={e.serviceId ?? ""}><option value="">—</option>{services.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select>
            </div>
            <div className="field"><label>Payment split (e.g. 30/30/30/10)</label><input name="paymentSplit" defaultValue={e.paymentSplit} /></div>
          </div>
          <EstimateEditor initial={e.lines.map((l) => ({ groupHeader: l.groupHeader, description: l.description, quantity: String(l.quantity), unit: l.unit, rate: (l.rateCents / 100).toFixed(2), taxable: l.taxable }))} />
          <div className="grid2">
            <div className="field"><label>Terms</label><textarea name="termsText" defaultValue={e.termsText} /></div>
            <div className="field"><label>Memo</label><textarea name="memo" defaultValue={e.memo} /></div>
          </div>
          {draft && <button type="submit">Save draft</button>}
        </fieldset>
        {!draft && <p className="small muted">Sent estimates are locked. {e.status !== "APPROVED" && "Use “Revise” to make a new version."}</p>}
      </form>

      <div className="card actions">
        {(draft || e.status === "SENT") && <form action={sendEstimate.bind(null, e.id)}><button>{draft ? "Send to client for approval" : "Resend"}</button></form>}
        {e.shareToken && <span className="small">Client link: <a href={appUrl(`/e/${e.shareToken}`)}>{appUrl(`/e/${e.shareToken}`)}</a></span>}
        {e.status === "SENT" && <form action={setEstimateStatus.bind(null, e.id, "DRAFT")}><button className="secondary">Revise (new version)</button></form>}
        {e.status === "SENT" && <form action={setEstimateStatus.bind(null, e.id, "DECLINED")}><button className="secondary">Mark declined</button></form>}
        {e.status !== "VOID" && e.status !== "APPROVED" && <form action={setEstimateStatus.bind(null, e.id, "VOID")}><button className="danger">Void</button></form>}
      </div>

      {e.status !== "APPROVED" && e.status !== "VOID" && (
        <details className="card">
          <summary>Record an approval received outside the portal (signed agreement)</summary>
          <form action={approveEstimateManually.bind(null, e.id)} className="grid3" style={{ marginTop: 10 }}>
            <div className="field"><label>Signed by</label><input name="approvedByName" required /></div>
            <div className="field"><label>Date signed</label><input type="date" name="approvedOn" defaultValue={ymd(today())} /></div>
            <div className="field"><label>&nbsp;</label><button>Mark approved</button></div>
          </form>
        </details>
      )}

      {e.status === "APPROVED" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Bill a percentage</h2>
          <form action={invoiceFromEstimate.bind(null, e.id)} className="grid4">
            <div className="field"><label>Percent of contract</label><input name="percent" defaultValue={String(nextPct)} required /></div>
            <div className="field"><label>Group header</label><input name="groupHeader" placeholder="e.g. Updated floor plan" /></div>
            <div className="field"><label>Description</label><input name="description" defaultValue={e.title} /></div>
            <div className="field"><label>&nbsp;</label><button>Create draft invoice</button></div>
          </form>
          {split.length > 0 && <p className="small muted">Payment split {e.paymentSplit}; {e.invoices.length} invoice(s) so far.</p>}
          {e.kind === "ESTIMATE" && (
            <form action={newEstimate.bind(null, e.projectId)} style={{ marginTop: 10 }}>
              <input type="hidden" name="parentId" value={e.id} />
              <input type="hidden" name="serviceId" value={e.serviceId ?? ""} />
              <div className="row"><input name="title" placeholder="Change order title, e.g. Additional 1,135 SF" style={{ maxWidth: 380 }} /><button className="secondary">New change order</button></div>
            </form>
          )}
          {e.changeOrders.length > 0 && (
            <ul>{e.changeOrders.map((c) => <li key={c.id}><Link href={`/estimates/${c.id}`}>{c.number}</Link> {c.title} <Chip s={c.status} /> <Money c={c.totalCents} /></li>)}</ul>
          )}
        </div>
      )}
      <Comments docType="estimate" docId={e.id} action={staffComment.bind(null, "estimate", e.id)} />
    </>
  );
}
