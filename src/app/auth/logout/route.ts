import { NextRequest, NextResponse } from "next/server";
import { signOut } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const audience = req.nextUrl.searchParams.get("a") === "client" ? "client" : "staff";
  await signOut(audience);
  return NextResponse.redirect(new URL(audience === "client" ? "/portal/login" : "/login", req.url), 303);
}
