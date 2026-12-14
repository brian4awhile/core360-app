import { Prisma } from "@prisma/client";
import { db } from "./db";
import { formatCounter } from "./numbering";

type Tx = Prisma.TransactionClient | typeof db;

/** Next display number for a key, e.g. nextNumber(org, "CLI") -> "CLI-0007". */
export async function nextNumber(orgId: string, prefix: string, tx: Tx = db): Promise<string> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO counter (org_id, key, value) VALUES (${orgId}::uuid, ${prefix}, 1)
    ON CONFLICT (org_id, key) DO UPDATE SET value = counter.value + 1
    RETURNING value`;
  return formatCounter(prefix, rows[0].value);
}
