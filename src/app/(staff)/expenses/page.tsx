import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { Flash, Money } from "@/components/ui";
import { formatDate, today, ymd } from "@/lib/dates";
import { saveExpense, deleteExpense, saveCategory } from "../../actions/admin";

export default async function Expenses({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; year?: string }> }) {
  const u = await requireStaff();
  const sp = await searchParams;
  const year = Number(sp.year || today().getUTCFullYear());
  const cats = await db.expenseCategory.findMany({ where: { orgId: u.orgId, active: true }, orderBy: { sort: "asc" } });
  const projects = await db.project.findMany({ where: { orgId: u.orgId }, orderBy: { name: "asc" } });
  const rows = await db.expense.findMany({
    where: { orgId: u.orgId, date: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) } },
    include: { category: true },
    orderBy: { date: "desc" },
  });
  const byCat = new Map<string, number>();
  rows.forEach((r) => byCat.set(r.category.name, (byCat.get(r.category.name) ?? 0) + r.amountCents));
  return (
    <>
      <h1>Expenses {year}</h1>
      <Flash sp={sp} />
      <form className="card" action={saveExpense}>
        <h2 style={{ marginTop: 0 }}>Add an expense</h2>
        <div className="grid4">
          <div className="field"><label>Date *</label><input type="date" name="date" defaultValue={ymd(today())} required /></div>
          <div className="field"><label>Vendor *</label><input name="vendor" required /></div>
          <div className="field"><label>Category *</label><select name="categoryId" required>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="field"><label>Amount ($) *</label><input name="amount" required /></div>
          <div className="field"><label>Project (if project-related)</label><select name="projectId"><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="field"><label>Paid with</label><input name="paidWith" placeholder="Card, account" /></div>
          <div className="field"><label>Receipt link</label><input name="receiptUrl" placeholder="Drive link" /></div>
          <div className="field"><label>&nbsp;</label><label><input type="checkbox" name="reimbursable" /> Reimbursable (bill to client)</label></div>
        </div>
        <div className="field"><label>Description</label><input name="description" /></div>
        <button>Save expense</button>
      </form>

      <div className="card">
        <div className="row">
          <h2 style={{ margin: 0 }}>Expenses</h2><span className="spacer" />
          <form className="row"><input name="year" defaultValue={year} style={{ width: 90 }} /><button className="secondary small">Show year</button></form>
          <a className="btn small" href={`/api/reports/expenses?year=${year}`}>Download CSV</a>
          <Link className="btn secondary small" href={`/reports?year=${year}`}>P&amp;L</Link>
        </div>
        <p className="small muted">{[...byCat.entries()].map(([k, v]) => `${k}: $${(v / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`).join(" · ") || "No expenses yet this year."}</p>
        <table className="small">
          <thead><tr><th>ID</th><th>Date</th><th>Vendor</th><th>Category</th><th>Description</th><th className="num">Amount</th><th></th></tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td>{e.number}</td><td>{formatDate(e.date)}</td><td>{e.vendor}</td><td>{e.category.name}</td>
                <td>{e.description}{e.receiptUrl && <> · <a href={e.receiptUrl}>receipt</a></>}{e.reimbursable && " · reimbursable"}</td>
                <td className="num"><Money c={e.amountCents} /></td>
                <td>{u.role !== "STAFF" && <form action={deleteExpense.bind(null, e.id)}><button className="danger small">Delete</button></form>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="card">
        <summary>Expense categories</summary>
        <p className="small muted">Group decides where it lands on the P&amp;L. Tax line is for your accountant (e.g. the Schedule C or 1120-S line).</p>
        <table className="small"><tbody>{cats.map((c) => <tr key={c.id}><td>{c.name}</td><td>{c.group}</td><td>{c.taxLine}</td></tr>)}</tbody></table>
        <form action={saveCategory} className="grid4" style={{ marginTop: 10 }}>
          <div className="field"><label>Name</label><input name="name" /></div>
          <div className="field"><label>Group</label><select name="group"><option>Operating</option><option>Cost of services</option></select></div>
          <div className="field"><label>Tax line</label><input name="taxLine" /></div>
          <div className="field"><label>&nbsp;</label><button className="secondary">Add / update</button></div>
        </form>
      </details>
    </>
  );
}
