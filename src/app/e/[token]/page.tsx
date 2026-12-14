import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { markEstimateViewed } from "@/lib/views";
import EstimateDocument from "@/components/EstimateDocument";
import ApprovePanel from "@/components/ApprovePanel";
import Comments from "@/components/Comments";
import { clientApproveEstimate, clientComment } from "../../actions/portal";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

export default async function SharedEstimate({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ err?: string; approved?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const e = await db.estimate.findUnique({
    where: { shareToken: token },
    include: { lines: { orderBy: { sort: "asc" } }, org: true, project: { include: { client: true } } },
  });
  if (!e || e.status === "DRAFT") notFound();
  await markEstimateViewed(e);
  return (
    <>
      <div className="portal-top"><b>{e.org.name}</b><a href="/portal">Client portal</a></div>
      <div className="portal-main">
        {sp.approved && <div className="flash ok">Thank you. Your approval is recorded.</div>}
        <div className="doc-wrap">
          <EstimateDocument e={e} />
          <ApprovePanel status={e.status} totalCents={e.totalCents} err={!!sp.err} action={clientApproveEstimate.bind(null, e.id, token)} />
        </div>
        <div style={{ marginTop: 18 }}><Comments docType="estimate" docId={e.id} action={clientComment.bind(null, "e", e.id, token)} /></div>
      </div>
    </>
  );
}
