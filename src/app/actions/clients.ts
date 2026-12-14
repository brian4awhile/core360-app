"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { nextNumber } from "@/lib/counters";
import { audit } from "@/lib/audit";
import { str, date, errMsg } from "@/lib/form";
import { parsePercentBps } from "@/lib/money";

function clientData(fd: FormData) {
  return {
    primaryFirstName: str(fd, "primaryFirstName"),
    primaryLastName: str(fd, "primaryLastName"),
    primaryEmail: str(fd, "primaryEmail").toLowerCase(),
    primaryPhone: str(fd, "primaryPhone"),
    secondaryFirstName: str(fd, "secondaryFirstName"),
    secondaryLastName: str(fd, "secondaryLastName"),
    secondaryEmail: str(fd, "secondaryEmail").toLowerCase(),
    secondaryPhone: str(fd, "secondaryPhone"),
    billingLine1: str(fd, "billingLine1"),
    billingLine2: str(fd, "billingLine2"),
    billingCity: str(fd, "billingCity"),
    billingState: str(fd, "billingState"),
    billingPostalCode: str(fd, "billingPostalCode"),
    billingCountry: str(fd, "billingCountry") || "US",
    clientSince: date(fd, "clientSince"),
    notes: str(fd, "notes"),
  };
}

export async function createClient(fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const data = clientData(fd);
  if (!data.primaryFirstName || !data.primaryLastName) redirect("/clients?err=First and last name are required");
  const c = await db.client.create({ data: { ...data, orgId: u.orgId, number: await nextNumber(u.orgId, "CLI") } });
  await audit(u.orgId, u.email, "client.create", "client", c.id);
  redirect(`/clients/${c.id}?ok=Client added`);
}

export async function updateClient(id: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  await db.client.update({ where: { id, orgId: u.orgId }, data: clientData(fd) });
  await audit(u.orgId, u.email, "client.update", "client", id);
  revalidatePath(`/clients/${id}`);
  redirect(`/clients/${id}?ok=Saved`);
}

function projectData(fd: FormData) {
  return {
    name: str(fd, "name"),
    status: str(fd, "status") || "In-Progress",
    projectType: str(fd, "projectType"),
    siteLine1: str(fd, "siteLine1"),
    siteCity: str(fd, "siteCity"),
    siteCounty: str(fd, "siteCounty"),
    siteState: str(fd, "siteState"),
    sitePostalCode: str(fd, "sitePostalCode"),
    taxRateBps: parsePercentBps(str(fd, "taxRate")) ?? 0,
    notes: str(fd, "notes"),
  };
}

export async function createProject(clientId: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const data = projectData(fd);
  if (!data.name) redirect(`/clients/${clientId}?err=Project name is required`);
  const client = await db.client.findFirstOrThrow({ where: { id: clientId, orgId: u.orgId } });
  const p = await db.project.create({
    data: { ...data, orgId: u.orgId, clientId: client.id, number: await nextNumber(u.orgId, "PRJ") },
  });
  await audit(u.orgId, u.email, "project.create", "project", p.id);
  redirect(`/projects/${p.id}`);
}

export async function updateProject(id: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  try {
    await db.project.update({ where: { id, orgId: u.orgId }, data: projectData(fd) });
    await audit(u.orgId, u.email, "project.update", "project", id);
  } catch (e) {
    redirect(`/projects/${id}?err=${encodeURIComponent(errMsg(e))}`);
  }
  redirect(`/projects/${id}?ok=Saved`);
}
