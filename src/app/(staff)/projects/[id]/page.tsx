import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { projectSummary } from "@/lib/ledger";
import { ProjectFields } from "@/components/forms";
import { Chip, Flash, Money, clientName } from "@/components/ui";
import { formatDate, ymd, today } from "@/lib/dates";
import { updateProject } from "../../../actions/clients";
import { newEstimate, newInvoice, createSeries, seriesAction } from "../../../actions/billing";
import { addDesignFile, removeDesignFile } from "../../../actions/design";
import { DESIGN_KINDS } from "@/lib/plugins";

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const u = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const p = await db.project.findFirst({ where: { id, orgId: u.orgId }, include: { client: true } });
  if (!p) notFound();
  const sum = await projectSummary(p.id);
  const estimates = await db.estimate.findMany({ where: { projectId: p.id }, orderBy: { createdAt: "asc" } });
  const series = await db.recurringSeries.findMany({
    where: { projectId: p.id },
    include: { invoices: { where: { status: { not: "VOID" } } } },
  });
  const services = await db.service.findMany({ where: { orgId: u.orgId, active: true }, orderBy: { code: "asc" } });
  const designFiles = await db.designFile.findMany({ where: { projectId: p.id, removedAt: null }, orderBy: { createdAt: "asc" } });
  const sourceName = { SKETCHUP: "SketchUp", POLYCAM: "Polycam", OTHER: "Other" } as const;
  const svcOptions = services.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>);
  return (
    <>
      <p className="small"><Link href={`/clients/${p.clientId}`}>← {clientName(p.client)}</Link></p>
      <h1>{p.name} <span className="muted small">{p.number}</span></h1>
      <Flash sp={sp} />
      {p.lateFlaggedAt && <div className="flash warn">Late-payment flag since {formatDate(p.lateFlaggedAt)}: a payment is more than 30 days past due. Services may be paused per the agreement.</div>}
      <div className="stats">
        <div className="stat"><div className="k">Contract value</div><div className="v"><Money c={sum.contractCents} /></div></div>
        <div className="stat"><div className="k">Billed to date</div><div className="v"><Money c={sum.billedCents} /></div></div>
        <div className="stat"><div className="k">Paid</div><div className="v"><Money c={sum.paidCents} /></div></div>
        <div className="stat"><div className="k">Balance due</div><div className="v"><Money c={sum.balanceCents} /></div></div>
      </div>
      <p className="muted small">Left to bill against approved estimates: <Money c={sum.remainingToBillCents} /></p>

      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Invoices</h2><span className="spacer" /></div>
        {sum.invoices.length === 0 ? <p className="muted">No invoices yet.</p> : (
          <table>
            <thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th className="num">Total</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {sum.invoices.map((i) => (
                <tr key={i.id}>
                  <td><Link href={`/invoices/${i.id}`}>{i.number}</Link>{i.seriesMonth ? <span className="muted small"> · month {i.seriesMonth}</span> : null}</td>
                  <td>{formatDate(i.issueDate)}</td>
                  <td><Chip s={i.displayStatus} /></td>
                  <td className="num"><Money c={i.totalCents} /></td>
                  <td className="num"><Money c={i.balanceCents} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <details style={{ marginTop: 12 }}>
          <summary>New invoice</summary>
          <form action={newInvoice.bind(null, p.id)} className="grid4" style={{ marginTop: 10 }}>
            <div className="field"><label>Service</label><select name="serviceId"><option value="">—</option>{svcOptions}</select></div>
            <div className="field"><label>Invoice date</label><input type="date" name="issueDate" defaultValue={ymd(today())} /></div>
            <div className="field"><label>Number (blank = automatic IN-MMDDYYYY)</label><input name="number" placeholder="e.g. IN-10079 for a Houzz import" /></div>
            <div className="field"><label>&nbsp;</label><button type="submit">Create draft</button></div>
          </form>
          <p className="small muted">To bill a percentage of an approved estimate, open the estimate and use “Bill a percentage”.</p>
        </details>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Estimates and change orders</h2>
        {estimates.length === 0 ? <p className="muted">No estimates yet.</p> : (
          <table>
            <thead><tr><th>Number</th><th>Title</th><th>Status</th><th className="num">Total</th></tr></thead>
            <tbody>
              {estimates.map((e) => (
                <tr key={e.id}>
                  <td><Link href={`/estimates/${e.id}`}>{e.number}</Link></td>
                  <td>{e.kind === "CHANGE_ORDER" ? "Change order: " : ""}{e.title}</td>
                  <td><Chip s={e.status} /></td>
                  <td className="num"><Money c={e.totalCents} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <details style={{ marginTop: 12 }}>
          <summary>New estimate</summary>
          <form action={newEstimate.bind(null, p.id)} className="grid3" style={{ marginTop: 10 }}>
            <div className="field"><label>Service</label><select name="serviceId"><option value="">—</option>{svcOptions}</select></div>
            <div className="field"><label>Title</label><input name="title" placeholder="e.g. CORE Design Framework, Phases 1-4" /></div>
            <div className="field"><label>&nbsp;</label><button type="submit">Create draft estimate</button></div>
          </form>
        </details>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Monthly recurring billing</h2>
        {series.map((s) => (
          <div key={s.id} className="card" style={{ background: "#fafbfb" }}>
            <div className="row">
              <div>
                <b>{s.name}</b> · <Money c={s.amountCents} /> / month on day {s.dayOfMonth} · <Chip s={s.status} />
                <div className="small muted">
                  {s.invoices.length} of {s.minimumMonths} minimum months billed
                  {s.endEvent ? `, then monthly until ${s.endEvent}` : ""}. Next invoice {s.status === "ACTIVE" ? formatDate(s.nextIssueDate) : "—"}. {s.autoSend ? "Sends automatically." : "Drafts for review."}
                </div>
              </div>
              <span className="spacer" />
              <form action={seriesAction.bind(null, s.id)} className="actions">
                {s.status === "ACTIVE" && <button name="action" value="draft_now" className="secondary small">Draft next invoice now</button>}
                {s.status === "ACTIVE" && <button name="action" value="pause" className="secondary small">Pause</button>}
                {s.status === "PAUSED" && <button name="action" value="resume" className="secondary small">Resume (extends schedule)</button>}
                {s.status !== "ENDED" && <button name="action" value="end" className="danger small">End series</button>}
              </form>
            </div>
          </div>
        ))}
        <details>
          <summary>Set up recurring billing</summary>
          <form action={createSeries.bind(null, p.id)} style={{ marginTop: 10 }}>
            <div className="grid4">
              <div className="field"><label>Name</label><input name="name" defaultValue="Design Phase" /></div>
              <div className="field"><label>Monthly amount ($)</label><input name="amount" placeholder="10000" required /></div>
              <div className="field"><label>First invoice date (e.g. signing)</label><input type="date" name="startDate" required /></div>
              <div className="field"><label>Day of month for later invoices</label><input name="dayOfMonth" placeholder="same as first" /></div>
              <div className="field"><label>Minimum months</label><input name="minimumMonths" defaultValue="9" /></div>
              <div className="field"><label>Then continues until</label><input name="endEvent" placeholder="permits issued" /></div>
              <div className="field"><label>Terms (days, 0 = due on receipt)</label><input name="termsDays" defaultValue="0" /></div>
              <div className="field"><label>Service</label><select name="serviceId"><option value="">—</option>{svcOptions}</select></div>
            </div>
            <div className="field"><label>Line text ({"{n}"} = month number, {"{min}"} = minimum)</label><input name="lineTemplate" placeholder="Design Phase, month {n} of {min} minimum" /></div>
            <label><input type="checkbox" name="autoSend" /> Send each month automatically (otherwise drafts wait for review)</label>
            <p><button type="submit">Save recurring billing</button></p>
          </form>
        </details>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Models and scans (SketchUp, Polycam)</h2>
        {designFiles.length === 0 ? <p className="muted">No models or scans linked yet.</p> : (
          <table>
            <thead><tr><th>Title</th><th>From</th><th>Type</th><th>Captured</th><th className="num">Area (SF)</th><th></th></tr></thead>
            <tbody>
              {designFiles.map((f) => (
                <tr key={f.id}>
                  <td><a href={f.url} target="_blank" rel="noopener noreferrer">{f.title}</a>{f.notes && <div className="small muted">{f.notes}</div>}</td>
                  <td>{sourceName[f.source]}</td>
                  <td>{f.kind}</td>
                  <td>{f.capturedOn ? formatDate(f.capturedOn) : "—"}</td>
                  <td className="num">{f.areaSqft != null ? f.areaSqft.toLocaleString("en-US") : "—"}</td>
                  <td><form action={removeDesignFile.bind(null, f.id)}><button className="secondary small">Remove</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <details style={{ marginTop: 12 }}>
          <summary>Add a model or scan link</summary>
          <form action={addDesignFile.bind(null, p.id)} style={{ marginTop: 10 }}>
            <div className="grid3">
              <div className="field"><label>Share link (Polycam, Trimble Connect, SketchUp, Drive)</label><input name="url" type="url" placeholder="https://poly.cam/capture/..." required /></div>
              <div className="field"><label>Title</label><input name="title" placeholder="e.g. Existing house scan, main level" /></div>
              <div className="field"><label>From</label><select name="source" defaultValue=""><option value="">Detect from link</option><option value="SKETCHUP">SketchUp</option><option value="POLYCAM">Polycam</option><option value="OTHER">Other</option></select></div>
              <div className="field"><label>Type</label><select name="kind">{DESIGN_KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
              <div className="field"><label>Captured or saved on</label><input type="date" name="capturedOn" /></div>
              <div className="field"><label>Measured floor area (SF)</label><input name="area" placeholder="e.g. 2450" inputMode="decimal" /></div>
            </div>
            <div className="field"><label>Notes</label><input name="notes" placeholder="What it covers, who captured it" /></div>
            <button type="submit">Add link</button>
          </form>
          <p className="small muted">Files stay in Polycam or where the model is saved; CORE360 keeps the link. A measured area can be used on a $/SF estimate line.</p>
        </details>
      </div>

      <details className="card">
        <summary>Project details</summary>
        <form action={updateProject.bind(null, p.id)} style={{ marginTop: 10 }}>
          <ProjectFields p={p} />
          <button type="submit">Save</button>
        </form>
      </details>
    </>
  );
}
