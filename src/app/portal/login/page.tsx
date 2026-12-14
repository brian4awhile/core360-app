import { redirect } from "next/navigation";
import { getClientSession, requestLoginLink } from "@/lib/auth";
import { str } from "@/lib/form";

export const dynamic = "force-dynamic";

async function send(fd: FormData) {
  "use server";
  const link = await requestLoginLink(str(fd, "email"), "client");
  redirect(link ? `/portal/login?sent=1&dev=${encodeURIComponent(link)}` : "/portal/login?sent=1");
}

export default async function PortalLogin({ searchParams }: { searchParams: Promise<{ sent?: string; dev?: string; bad?: string }> }) {
  if (await getClientSession()) redirect("/portal");
  const sp = await searchParams;
  return (
    <div className="center-box card">
      <h1>SENERGY360 client portal</h1>
      <p className="muted">Enter the email on your SENERGY360 account and we&apos;ll send you a sign-in link.</p>
      {sp.bad && <div className="flash err">That link has expired or was already used. Request a new one.</div>}
      {sp.sent && <div className="flash ok">If that email is on a client account, a sign-in link is on its way.</div>}
      {sp.dev && (
        <div className="flash warn small">
          Development only: <a href={sp.dev}>sign in with this link</a>
        </div>
      )}
      <form action={send}>
        <div className="field">
          <label>Email</label>
          <input name="email" type="email" required autoFocus />
        </div>
        <button type="submit">Email me a link</button>
      </form>
    </div>
  );
}
