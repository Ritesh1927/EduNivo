import { connectDB } from "@/lib/db";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { handleError, isObjectId, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { PartnerWithdrawRequest, WITHDRAW_STATUSES } from "@/models/partners/PartnerWithdrawRequest";
import "@/models/partners/PartnerInfluencer";

// GET /api/superadmin/partners/withdrawals?status=&influencerId=&page=
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp);
    const filter: Record<string, unknown> = {};
    const status = sp.get("status");
    if (status && (WITHDRAW_STATUSES as readonly string[]).includes(status)) filter.status = status;
    const influencerId = sp.get("influencerId");
    if (isObjectId(influencerId)) filter.influencerId = influencerId;
    const [rows, total, totals] = await Promise.all([
      PartnerWithdrawRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("influencerId", "name email").lean(),
      PartnerWithdrawRequest.countDocuments(filter),
      PartnerWithdrawRequest.aggregate<{ _id: string; n: number; amount: number }>([{ $group: { _id: "$status", n: { $sum: 1 }, amount: { $sum: "$amount" } } }]),
    ]);
    return ok({ data: rows, totals: Object.fromEntries(totals.map((t) => [t._id, { count: t.n, amount: t.amount }])), pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load withdrawal requests.");
  }
}
