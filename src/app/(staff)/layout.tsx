import Link from "next/link";
import { requireStaff } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return (
    <div className="shell">
      <nav className="nav">
        <div className="brand">CORE360</div>
        <div className="sub">Estimates &amp; Invoicing</div>
        <Link href="/">Dashboard</Link>
        <Link href="/clients">Clients &amp; projects</Link>
        <Link href="/invoices">Invoices</Link>
        <Link href="/estimates">Estimates</Link>
        <Link href="/expenses">Expenses</Link>
        <Link href="/reports">Reports</Link>
        <Link href="/outbox">Email outbox</Link>
        <Link href="/settings">Settings</Link>
        <div className="who">
          {user.name} ({user.role.toLowerCase()})
          <form action="/auth/logout?a=staff" method="post" style={{ marginTop: 6 }}>
            <button className="secondary small" type="submit">Sign out</button>
          </form>
        </div>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}
