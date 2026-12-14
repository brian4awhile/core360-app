import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { ClientFields } from "@/components/forms";
import { Flash, clientName } from "@/components/ui";
import { createClient } from "../../actions/clients";

export default async function Clients({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const u = await requireStaff();
  const sp = await searchParams;
  const clients = await db.client.findMany({
    where: { orgId: u.orgId },
    include: { projects: { orderBy: { createdAt: "asc" } } },
    orderBy: { primaryLastName: "asc" },
  });
  return (
    <>
      <h1>Clients &amp; projects</h1>
      <Flash sp={sp} />
      <div className="card">
        <table>
          <thead><tr><th>Client</th><th>Name</th><th>Email</th><th>Projects</th></tr></thead>
          <tbody>
            {clients.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/clients/${c.id}`}>{c.number}</Link></td>
                <td>{clientName(c)}</td>
                <td>{c.primaryEmail}</td>
                <td>{c.projects.map((p, i) => <span key={p.id}>{i > 0 && ", "}<Link href={`/projects/${p.id}`}>{p.name}</Link></span>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="card">
        <summary>Add a client</summary>
        <form action={createClient}>
          <ClientFields />
          <button type="submit">Add client</button>
        </form>
      </details>
    </>
  );
}
