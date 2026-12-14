import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClient } from "@/lib/auth";
import { db } from "@/lib/db";
import { markEstimateViewed } from "@/lib/views";
import EstimateDocument from "@/components/EstimateDocument";
import ApprovePanel from "@/components/ApprovePanel";
import Comments from "@/components/Comments";
import { clientApproveEstimate, clientComment } from "../../../actions/portal";

export const dynamic = "force-dynamic";

export default async function PortalEstimate({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; approved?: string }> }) {
  const s = await requireClient();
  const { id } = await params;
  const sp = await searchParams;
  const e = await db.estimate.findUnique({ where: { id }, include: { lines: { orderBy: { sort: "asc" } }, org: true, project: { include: { client: true } } } });
  if (!e || !s.clientIds.includes(e.project.clientId) || e.status === "DRAFT") notFound();
  await markEstimateViewed(e);
  return (
    <>
      <div className="portal-top"><b>{e.org.name}</b><Link href="/portal">← All projects</Link></div>
      <div className="portal-main">
        {sp.approved && <div className="flash ok">Thank you. Your approval is recorded.</div>}
        <div className="doc-wrap">
          <EstimateDocument e={e} />
          <ApprovePanel status={e.status} totalCents={e.totalCents} err={!!sp.err} action={clientApproveEstimate.bind(null, e.id, undefined)} />
        </div>
        <div style={{ marginTop: 18 }}><Comments docType="estimate" docId={e.id} action={clientComment.bind(null, "e", e.id, undefined)} /></div>
      </div>
    </>
  );
}
