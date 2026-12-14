import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { Chip, Money } from "@/components/ui";
import { formatDate } from "@/lib/dates";

export default async function Estimates() {
  const u = await requireStaff();
  const rows = await db.estimate.findMany({ where: { orgId: u.orgId }, include: { project: true }, orderBy: { createdAt: "desc" } });
  return (
    <>
      <h1>Estimates</h1>
      <p className="muted">Create estimates from a project page. An approved estimate sets the project&apos;s contract value, which invoices bill against.</p>
      <div className="card">
        <table>
          <thead><tr><th>Number</th><th>Project</th><th>Title</th><th>Created</th><th>Status</th><th className="num">Total</th></tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td><Link href={`/estimates/${e.id}`}>{e.number}</Link></td>
                <td><Link href={`/projects/${e.projectId}`}>{e.project.name}</Link></td>
                <td>{e.title}</td>
                <td>{formatDate(e.createdAt)}</td>
                <td><Chip s={e.status} /></td>
                <td className="num"><Money c={e.totalCents} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
