import { db } from "./db";

// Every email goes through the outbox. Nothing leaves the app unless an email
// provider is configured (EMAIL_PROVIDER=resend + RESEND_API_KEY + EMAIL_FROM).
// Bank details are never put in an email: emails link to the client's page.

export function emailConfigured(): boolean {
  return process.env.EMAIL_PROVIDER === "resend" && !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
}

export async function sendEmail(opts: { to: string; subject: string; body: string; kind: string }) {
  const row = await db.emailOutbox.create({
    data: { toEmail: opts.to, subject: opts.subject, body: opts.body, kind: opts.kind },
  });
  if (!emailConfigured()) {
    await db.emailOutbox.update({ where: { id: row.id }, data: { status: "NOT_CONFIGURED" } });
    return row;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [opts.to],
        subject: opts.subject,
        text: opts.body,
      }),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    await db.emailOutbox.update({ where: { id: row.id }, data: { status: "SENT", sentAt: new Date() } });
  } catch (e) {
    await db.emailOutbox.update({
      where: { id: row.id },
      data: { status: "FAILED", error: String(e).slice(0, 500) },
    });
  }
  return row;
}

export function appUrl(path = ""): string {
  return `${(process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")}${path}`;
}

/** Notify every active owner/staff user. */
export async function notifyStaff(orgId: string, subject: string, body: string) {
  const users = await db.user.findMany({ where: { orgId, active: true, role: { in: ["OWNER", "STAFF"] } } });
  for (const u of users) await sendEmail({ to: u.email, subject, body, kind: "staff_notice" });
}
