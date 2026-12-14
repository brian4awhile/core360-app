import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { ClientFields, ProjectFields } from "@/components/forms";
import { Flash, clientName } from "@/components/ui";
import { createProject, updateClient } from "../../../actions/clients";

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const u = await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  const c = await db.client.findFirst({ where: { id, orgId: u.orgId }, include: { projects: true } });
  if (!c) notFound();
  return (
    <>
      <p className="small"><Link href="/clients">← Clients</Link></p>
      <h1>{clientName(c)} <span className="muted small">{c.number}</span></h1>
      <Flash sp={sp} />
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Projects</h2>
        {c.projects.length === 0 ? <p className="muted">No projects yet.</p> : (
          <ul>{c.projects.map((p) => <li key={p.id}><Link href={`/projects/${p.id}`}>{p.name}</Link> <span className="muted small">{p.number} · {p.status}</span></li>)}</ul>
        )}
        <details>
          <summary>Add a project</summary>
          <form action={createProject.bind(null, c.id)}>
            <ProjectFields />
            <button type="submit">Add project</button>
          </form>
        </details>
      </div>
      <form className="card" action={updateClient.bind(null, c.id)}>
        <h2 style={{ marginTop: 0 }}>Client details</h2>
        <ClientFields c={c} />
        <button type="submit">Save</button>
      </form>
    </>
  );
}
