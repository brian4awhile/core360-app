import { Prisma } from "@prisma/client";
import { db } from "./db";

export async function audit(
  orgId: string,
  actor: string,
  action: string,
  entityType: string,
  entityId: string,
  data?: Record<string, unknown>,
) {
  await db.auditLog.create({
    data: {
      orgId,
      actor,
      action,
      entityType,
      entityId,
      data: data ? (data as Prisma.InputJsonValue) : undefined,
    },
  });
}
