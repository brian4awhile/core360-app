"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { str, date } from "@/lib/form";
import { DESIGN_KINDS, detectSource, parseDesignUrl, parseSqft, type DesignSourceKey } from "@/lib/plugins";

const SOURCES: DesignSourceKey[] = ["SKETCHUP", "POLYCAM", "OTHER"];

export async function addDesignFile(projectId: string, fd: FormData) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const back = `/projects/${projectId}`;
  const p = await db.project.findFirst({ where: { id: projectId, orgId: u.orgId } });
  if (!p) redirect("/clients?err=Project not found");
  const link = parseDesignUrl(str(fd, "url"));
  if ("error" in link) redirect(`${back}?err=${encodeURIComponent(link.error)}`);
  const picked = str(fd, "source") as DesignSourceKey;
  const source = SOURCES.includes(picked) ? picked : detectSource(link.url);
  const kindRaw = str(fd, "kind");
  const kind = (DESIGN_KINDS as readonly string[]).includes(kindRaw) ? kindRaw : "Other";
  const areaText = str(fd, "area");
  const areaSqft = parseSqft(areaText);
  if (areaText && areaSqft === null) redirect(`${back}?err=${encodeURIComponent("Area should be a number of square feet, e.g. 2450")}`);
  const title = str(fd, "title") || `${source === "POLYCAM" ? "Polycam" : source === "SKETCHUP" ? "SketchUp" : "Link"} ${kind.toLowerCase()}`;
  const f = await db.designFile.create({
    data: {
      orgId: u.orgId,
      projectId: p.id,
      source,
      kind,
      title,
      url: link.url,
      capturedOn: date(fd, "capturedOn"),
      areaSqft,
      notes: str(fd, "notes"),
      createdBy: u.email,
    },
  });
  await audit(u.orgId, u.email, "design_file.add", "design_file", f.id, { projectId: p.id, source, kind, title, areaSqft });
  revalidatePath(back);
  redirect(`${back}?ok=Link added`);
}

export async function removeDesignFile(id: string) {
  const u = await requireStaff(["OWNER", "STAFF"]);
  const f = await db.designFile.findFirst({ where: { id, orgId: u.orgId, removedAt: null } });
  if (!f) redirect("/clients?err=Link not found");
  await db.designFile.update({ where: { id: f.id }, data: { removedAt: new Date() } });
  await audit(u.orgId, u.email, "design_file.remove", "design_file", f.id, { projectId: f.projectId, title: f.title });
  revalidatePath(`/projects/${f.projectId}`);
  redirect(`/projects/${f.projectId}?ok=Link removed`);
}
