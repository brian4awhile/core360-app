import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { arAging, billedVsContract, profitAndLoss } from "@/lib/reports";
import { AGING_BUCKETS } from "@/lib/billing";
import { Money } from "@/components/ui";
import { formatDate, today } from "@/lib/dates";

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default async function Reports({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const u = await requireStaff();
  const sp = await searchParams;
  const year = Number(sp.year || today().getUTCFullYear());
  const aging = await arAging(u.orgId);
  const bvc = await billedVsContract(u.orgId);
  const pnl = await profitAndLoss(u.orgId, year);
  const total = (v: number[]) => v.reduce((a, b) => a + b, 0);
  const Row = ({ label, v, bold }: { label: string; v: number[]; bold?: boolean }) => (
    <tr style={bold ? { fontWeight: 700 } : {}}><td>{label}</td>{v.map((x, i) => <td key={i} className="num">{x ? <Money c={x} /> : ""}</td>)}<td className="num"><Money c={total(v)} /></td></tr>
  );
  return (
    <>
      <h1>Reports</h1>
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Profit &amp; Loss {year} (cash basis)</h2><span className="spacer" />
          <form className="row"><input name="year" defaultValue={year} style={{ width: 90 }} /><button className="secondary small">Show</button></form>
          <a className="btn small" href={`/api/reports/pnl?year=${year}`}>Download CSV</a>
          <a className="btn secondary small" href={`/api/reports/expenses?year=${year}`}>Expenses CSV</a>
          <a className="btn secondary small" href={`/api/reports/payments?year=${year}`}>Payments CSV</a>
        </div>
        <p className="small muted">Income is payments received, by service. Expenses are by category. Share the CSVs with your accountant. A balance sheet comes with the ledger in the accounting stage.</p>
        <div style={{ overflowX: "auto" }}>
          <table className="small">
            <thead><tr><th></th>{M.map((m) => <th key={m} className="num">{m}</th>)}<th className="num">Total</th></tr></thead>
            <tbody>
              <tr><td colSpan={14}><b>Income</b></td></tr>
              {pnl.income.map(([k, v]) => <Row key={k} label={k} v={v} />)}
              <Row label="Total income" v={pnl.incomeTotal} bold />
              <tr><td colSpan={14}><b>Cost of services</b></td></tr>
              {pnl.cos.map(([k, v]) => <Row key={k} label={k} v={v.m} />)}
              <Row label="Gross profit" v={pnl.gross} bold />
              <tr><td colSpan={14}><b>Operating expenses</b></td></tr>
              {pnl.opx.map(([k, v]) => <Row key={k} label={k} v={v.m} />)}
              <Row label="Total operating expenses" v={pnl.opxTotal} bold />
              <Row label="Net income" v={pnl.net} bold />
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Accounts receivable aging</h2><span className="spacer" /><a className="btn small" href="/api/reports/ar-aging">Download CSV</a></div>
        <div className="stats" style={{ gridTemplateColumns: "repeat(5, 1fr)", marginTop: 12 }}>
          {AGING_BUCKETS.map((b) => <div key={b} className="stat"><div className="k">{b === "Current" ? "Current" : `${b} days`}</div><div className="v"><Money c={aging.totals[b]} /></div></div>)}
        </div>
        <table className="small"><tbody>
          {aging.rows.map((r, i) => <tr key={i}><td><Link href={`/invoices/${r.invoiceId}`}>{r.invoice}</Link></td><td>{r.project}</td><td>{r.label}</td><td>{formatDate(r.due)}</td><td>{r.bucket}</td><td className="num"><Money c={r.openCents} /></td></tr>)}
        </tbody></table>
      </div>

      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Billed vs contract</h2><span className="spacer" /><a className="btn small" href="/api/reports/billed-vs-contract">Download CSV</a></div>
        <table className="small">
          <thead><tr><th>Project</th><th className="num">Contract</th><th className="num">Billed</th><th className="num">Paid</th><th className="num">Balance</th></tr></thead>
          <tbody>{bvc.map((r) => <tr key={r.projectId}><td><Link href={`/projects/${r.projectId}`}>{r.project}</Link></td><td className="num"><Money c={r.contract} /></td><td className="num"><Money c={r.billed} /></td><td className="num"><Money c={r.paid} /></td><td className="num"><Money c={r.balance} /></td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
