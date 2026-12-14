import { NextRequest, NextResponse } from "next/server";
import { getStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { arAging, billedVsContract, dollars, paymentsReceived, profitAndLoss, toCsv, ymd } from "@/lib/reports";
import { parseYmd, today } from "@/lib/dates";

// CSV exports (for the accountant). Bank details are never included.
export async function GET(req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const u = await getStaff();
  if (!u) return new NextResponse("Sign in first", { status: 401 });
  const { name } = await params;
  const q = req.nextUrl.searchParams;
  const year = Number(q.get("year") || today().getUTCFullYear());
  let rows: (string | number)[][] = [];
  if (name === "ar-aging") {
    const r = await arAging(u.orgId);
    rows = [["Invoice", "Project", "Payment", "Due", "Bucket", "Open ($)"], ...r.rows.map((x) => [x.invoice, x.project, x.label, ymd(x.due), x.bucket, dollars(x.openCents)])];
  } else if (name === "payments") {
    const from = q.get("from") ? parseYmd(q.get("from")!) : new Date(Date.UTC(year, 0, 1));
    const to = q.get("to") ? parseYmd(q.get("to")!) : new Date(Date.UTC(year, 11, 31));
    const r = await paymentsReceived(u.orgId, from, to);
    rows = [["Payment ID", "Date received", "Invoice No.", "Project", "Service ID", "Method", "Reference", "Amount ($)"], ...r.map((p) => [p.number, ymd(p.receivedOn), p.invoice.number, p.invoice.project.name, p.invoice.service?.code ?? "", p.method, p.reference, dollars(p.amountCents)])];
  } else if (name === "billed-vs-contract") {
    const r = await billedVsContract(u.orgId);
    rows = [["Project", "Contract ($)", "Billed ($)", "Paid ($)", "Balance ($)"], ...r.map((x) => [x.project, dollars(x.contract), dollars(x.billed), dollars(x.paid), dollars(x.balance)])];
  } else if (name === "pnl") {
    const p = await profitAndLoss(u.orgId, year);
    const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const line = (label: string, v: number[]) => [label, ...v.map(dollars), dollars(v.reduce((a, b) => a + b, 0))];
    rows = [
      [`SENERGY360 Profit & Loss ${year} (cash basis)`],
      ["Line", ...m, "Total"],
      ["INCOME"],
      ...p.income.map(([k, v]) => line(k, v)),
      line("Total income", p.incomeTotal),
      ["COST OF SERVICES"],
      ...p.cos.map(([k, v]) => line(k, v.m)),
      line("Total cost of services", p.cosTotal),
      line("Gross profit", p.gross),
      ["OPERATING EXPENSES"],
      ...p.opx.map(([k, v]) => line(k, v.m)),
      line("Total operating expenses", p.opxTotal),
      line("Net income", p.net),
    ];
  } else if (name === "expenses") {
    const r = await db.expense.findMany({ where: { orgId: u.orgId, date: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) } }, include: { category: true }, orderBy: { date: "asc" } });
    rows = [["Expense ID", "Date", "Vendor", "Category", "Group", "Tax line", "Description", "Amount ($)", "Reimbursable?", "Paid with", "Receipt link"], ...r.map((e) => [e.number, ymd(e.date), e.vendor, e.category.name, e.category.group, e.category.taxLine, e.description, dollars(e.amountCents), e.reimbursable ? "Yes" : "No", e.paidWith, e.receiptUrl])];
  } else {
    return new NextResponse("Unknown report", { status: 404 });
  }
  return new NextResponse(toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="senergy360-${name}-${year}.csv"` },
  });
}
