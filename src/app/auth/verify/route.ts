import { NextRequest, NextResponse } from "next/server";
import { verifyLoginToken } from "@/lib/auth";

// GET shows a "Continue" button; POST signs in. Email security scanners that
// open links automatically only GET, so they can't use up the one-time link.
export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get("token") || "").replace(/[^A-Za-z0-9_-]/g, "");
  const a = req.nextUrl.searchParams.get("a") === "client" ? "client" : "staff";
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in</title>
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f7f8;color:#1d2327}div{max-width:380px;margin:90px auto;background:#fff;border:1px solid #dde2e5;border-radius:10px;padding:24px}button{font:inherit;background:#b08d3c;color:#fff;border:0;border-radius:6px;padding:9px 18px;cursor:pointer}</style></head>
<body><div><h2>${a === "client" ? "SENERGY360 client portal" : "CORE360"}</h2><p>Press continue to finish signing in.</p>
<form method="post" action="/auth/verify?a=${a}"><input type="hidden" name="token" value="${token}"><button type="submit">Continue</button></form></div></body></html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Referrer-Policy": "no-referrer" } });
}

export async function POST(req: NextRequest) {
  const fd = await req.formData();
  const token = String(fd.get("token") || "");
  const audience = req.nextUrl.searchParams.get("a") === "client" ? "client" : "staff";
  const ok = await verifyLoginToken(token, audience);
  const target = ok ? (audience === "client" ? "/portal" : "/") : audience === "client" ? "/portal/login?bad=1" : "/login?bad=1";
  return NextResponse.redirect(new URL(target, req.url), 303);
}
