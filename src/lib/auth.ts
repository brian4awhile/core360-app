import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { appUrl, emailConfigured, sendEmail } from "./email";

// Magic-link sign-in for staff and clients. No passwords are stored.

const STAFF_COOKIE = "c360_staff";
const CLIENT_COOKIE = "c360_client";
const LINK_TTL_MIN = 20;
const SESSION_DAYS = 14;

export type Audience = "staff" | "client";

function normalize(email: string) {
  return email.trim().toLowerCase();
}

/** Clients may sign in with any email on a client record (primary or secondary). */
export async function clientIdsForEmail(email: string): Promise<string[]> {
  const e = normalize(email);
  const rows = await db.client.findMany({
    where: {
      OR: [
        { primaryEmail: { equals: e, mode: "insensitive" } },
        { secondaryEmail: { equals: e, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

/**
 * Create a login link and email it. Always behaves the same whether or not the
 * email is known, so the form can't be used to discover addresses.
 * Returns the link only in development without an email provider, so a
 * developer can sign in locally.
 */
export async function requestLoginLink(emailRaw: string, audience: Audience): Promise<string | null> {
  const email = normalize(emailRaw);
  const known =
    audience === "staff"
      ? !!(await db.user.findFirst({ where: { email, active: true } }))
      : (await clientIdsForEmail(email)).length > 0;
  if (!known) return null;
  const token = randomToken();
  await db.loginToken.create({
    data: {
      tokenHash: sha256(token),
      email,
      audience,
      expiresAt: new Date(Date.now() + LINK_TTL_MIN * 60_000),
    },
  });
  const link = appUrl(`/auth/verify?token=${token}&a=${audience}`);
  await sendEmail({
    to: email,
    subject: audience === "staff" ? "Your CORE360 sign-in link" : "Your SENERGY360 client portal link",
    body: `Use this link to sign in. It works once and expires in ${LINK_TTL_MIN} minutes.\n\n${link}\n\nIf you didn't ask for it, ignore this email.`,
    kind: "magic_link",
  });
  if (process.env.NODE_ENV !== "production" && !emailConfigured()) return link;
  return null;
}

export async function verifyLoginToken(token: string, audience: Audience): Promise<boolean> {
  const row = await db.loginToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.audience !== audience || row.usedAt || row.expiresAt < new Date()) return false;
  await db.loginToken.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  const user = audience === "staff" ? await db.user.findFirst({ where: { email: row.email, active: true } }) : null;
  if (audience === "staff" && !user) return false;
  const session = randomToken();
  await db.session.create({
    data: {
      tokenHash: sha256(session),
      audience,
      userId: user?.id,
      email: row.email,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
    },
  });
  (await cookies()).set(audience === "staff" ? STAFF_COOKIE : CLIENT_COOKIE, session, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  return true;
}

async function sessionFor(audience: Audience) {
  const raw = (await cookies()).get(audience === "staff" ? STAFF_COOKIE : CLIENT_COOKIE)?.value;
  if (!raw) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha256(raw) } });
  if (!s || s.audience !== audience || s.expiresAt < new Date()) return null;
  return s;
}

export async function getStaff() {
  const s = await sessionFor("staff");
  if (!s?.userId) return null;
  const user = await db.user.findUnique({ where: { id: s.userId }, include: { org: true } });
  return user && user.active ? user : null;
}

export async function requireStaff(roles?: ("OWNER" | "STAFF" | "BOOKKEEPER")[]) {
  const u = await getStaff();
  if (!u) redirect("/login");
  if (roles && !roles.includes(u.role)) redirect("/?denied=1");
  return u;
}

export async function getClientSession() {
  const s = await sessionFor("client");
  if (!s) return null;
  const clientIds = await clientIdsForEmail(s.email);
  if (clientIds.length === 0) return null;
  return { email: s.email, clientIds };
}

export async function requireClient() {
  const c = await getClientSession();
  if (!c) redirect("/portal/login");
  return c;
}

export async function signOut(audience: Audience) {
  const name = audience === "staff" ? STAFF_COOKIE : CLIENT_COOKIE;
  const jar = await cookies();
  const raw = jar.get(name)?.value;
  if (raw) await db.session.deleteMany({ where: { tokenHash: sha256(raw) } });
  jar.delete(name);
}

export async function requestIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "";
}
