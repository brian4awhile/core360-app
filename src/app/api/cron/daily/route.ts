import { NextRequest, NextResponse } from "next/server";
import { runDaily } from "@/lib/jobs";

// Daily job: recurring invoices, reminders, late flags. Call once a day with
// header "Authorization: Bearer $CRON_SECRET" (Vercel Cron does this).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  return NextResponse.json(await runDaily());
}
