import { requirePartner } from "@/lib/partners/auth";
import { handleError, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { COMMISSION_STATUSES, PartnerCommission } from "@/models/partners/PartnerCommission";

// GET /api/partners/me/commissions?status=&page= -- own commissions only
export async function GET(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp, 15);
    const filter: Record<string, unknown> = { influencerId: gate.influencer._id };
    const status = sp.get("status");
    if (status && (COMMISSION_STATUSES as readonly string[]).includes(status)) filter.status = status;
    const [rows, total] = await Promise.all([
      PartnerCommission.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select("schoolName code kind baseAmount commissionType rate amount paidAmount status createdAt").lean(),
      PartnerCommission.countDocuments(filter),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load commissions.");
  }
}
