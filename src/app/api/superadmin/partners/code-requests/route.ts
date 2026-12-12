import { connectDB } from "@/lib/db";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { handleError, isObjectId, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { CODE_REQUEST_STATUSES } from "@/lib/partners/options";
import { PartnerCodeRequest } from "@/models/partners/PartnerCodeRequest";
import "@/models/partners/PartnerInfluencer";

// GET /api/superadmin/partners/code-requests?status=&influencerId=&page=
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp);
    const filter: Record<string, unknown> = {};
    const status = sp.get("status");
    if (status && (CODE_REQUEST_STATUSES as readonly string[]).includes(status)) filter.status = status;
    const influencerId = sp.get("influencerId");
    if (isObjectId(influencerId)) filter.influencerId = influencerId;
    const [rows, total, totals] = await Promise.all([
      PartnerCodeRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("influencerId", "name email status").lean(),
      PartnerCodeRequest.countDocuments(filter),
      PartnerCodeRequest.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    ]);
    return ok({ data: rows, totals: Object.fromEntries(totals.map((t) => [t._id, t.n])), pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load code requests.");
  }
}
