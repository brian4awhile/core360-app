import { redirect } from "next/navigation";
import { requestLoginLink, getStaff } from "@/lib/auth";
import { str } from "@/lib/form";

export const dynamic = "force-dynamic";

async function send(fd: FormData) {
  "use server";
  const link = await requestLoginLink(str(fd, "email"), "staff");
  redirect(link ? `/login?sent=1&dev=${encodeURIComponent(link)}` : "/login?sent=1");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ sent?: string; dev?: string; bad?: string }> }) {
  if (await getStaff()) redirect("/");
  const sp = await searchParams;
  return (
    <div className="center-box card">
      <h1>CORE360 Billing</h1>
      <p className="muted">SENERGY360 staff sign-in. We email you a one-time link; there is no password.</p>
      {sp.bad && <div className="flash err">That link has expired or was already used. Request a new one.</div>}
      {sp.sent ? (
        <div className="flash ok">If that email belongs to a staff account, a sign-in link is on its way.</div>
      ) : null}
      {sp.dev && (
        <div className="flash warn small">
          Development only (no email provider set): <a href={sp.dev}>sign in with this link</a>
        </div>
      )}
      <form action={send}>
        <div className="field">
          <label>Email</label>
          <input name="email" type="email" required autoFocus />
        </div>
        <button type="submit">Email me a sign-in link</button>
      </form>
      <p className="small muted" style={{ marginTop: 20 }}>Clients: use the <a href="/portal/login">client portal</a>.</p>
    </div>
  );
}
