import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { emailConfigured } from "@/lib/email";

export default async function Outbox() {
  await requireStaff(["OWNER"]);
  const rows = await db.emailOutbox.findMany({ where: { kind: { not: "magic_link" } }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <>
      <h1>Email outbox</h1>
      <p className="muted">Every email the app sends or would send. {emailConfigured() ? "Email delivery is on." : "No email provider is set, so nothing has left the app (status NOT_CONFIGURED)."} Sign-in links are not listed.</p>
      <div className="card">
        <table className="small">
          <thead><tr><th>When</th><th>To</th><th>Kind</th><th>Subject</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.createdAt.toLocaleString("en-US")}</td><td>{r.toEmail}</td><td>{r.kind}</td>
                <td><details><summary>{r.subject}</summary><pre style={{ whiteSpace: "pre-wrap" }}>{r.body}</pre></details></td>
                <td>{r.status}{r.error && <div className="muted">{r.error}</div>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
