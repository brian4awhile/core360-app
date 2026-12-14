import { db } from "@/lib/db";
import { formatDate } from "@/lib/dates";

export default async function Comments({ docType, docId, action }: { docType: string; docId: string; action?: (fd: FormData) => Promise<void> }) {
  const rows = await db.comment.findMany({ where: { docType, docId }, orderBy: { createdAt: "asc" } });
  return (
    <div className="card no-print" id="comments">
      <h3 style={{ marginTop: 0 }}>Comments</h3>
      {rows.length === 0 && <p className="muted small">No comments yet.</p>}
      {rows.map((c) => (
        <div key={c.id} style={{ marginBottom: 10 }}>
          <div className="small"><b>{c.authorName}</b> <span className="muted">{c.authorType === "staff" ? "SENERGY360" : "Client"} · {formatDate(c.createdAt)}</span></div>
          <div style={{ whiteSpace: "pre-wrap" }}>{c.body}</div>
        </div>
      ))}
      {action && (
        <form action={action}>
          <textarea name="body" placeholder="Write a comment" required />
          <button type="submit" className="small" style={{ marginTop: 6 }}>Post comment</button>
        </form>
      )}
    </div>
  );
}
