import type { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { escapeRegex } from "@/lib/helpers";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { campaignStats } from "@/lib/partners/analytics";
import { clearPartnerCache } from "@/lib/partners/cache";
import { handleError, ok, pageMeta, pageParams, PartnerError } from "@/lib/partners/http";
import { campaignSchema } from "@/lib/partners/validation";
import { PartnerCampaign } from "@/models/partners/PartnerCampaign";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";

// GET  /api/superadmin/partners/campaigns?state=running|upcoming|ended|archived&search=&page=
//      ?minimal=1 -> { _id, name } of non-archived campaigns for pickers
// POST /api/superadmin/partners/campaigns
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    if (sp.get("minimal") === "1") {
      const rows = await PartnerCampaign.find({ isArchived: false }).sort({ startDate: -1 }).limit(500).select("name startDate endDate").lean();
      return ok({ data: rows });
    }
    const { page, limit, skip } = pageParams(sp);
    const now = new Date();
    const filter: Record<string, unknown> = { isArchived: false };
    const state = sp.get("state");
    if (state === "running") Object.assign(filter, { startDate: { $lte: now }, endDate: { $gte: now } });
    if (state === "upcoming") filter.startDate = { $gt: now };
    if (state === "ended") filter.endDate = { $lt: now };
    if (state === "archived") filter.isArchived = true;
    const search = sp.get("search")?.trim();
    if (search) filter.name = { $regex: escapeRegex(search), $options: "i" };

    const [rows, total] = await Promise.all([
      PartnerCampaign.find(filter).sort({ startDate: -1 }).skip(skip).limit(limit).populate("influencerIds", "name").lean(),
      PartnerCampaign.countDocuments(filter),
    ]);
    const ids = rows.map((r) => r._id as Types.ObjectId);
    const [stats, codes] = await Promise.all([campaignStats(ids), PartnerPromoCode.find({ campaignId: { $in: ids } }).select("code campaignId").lean()]);
    const codesBy = new Map<string, { _id: string; code: string }[]>();
    for (const c of codes) codesBy.set(String(c.campaignId), [...(codesBy.get(String(c.campaignId)) ?? []), { _id: String(c._id), code: c.code }]);
    const data = rows.map((r) => ({
      ...r,
      influencers: (r.influencerIds as unknown as { _id: Types.ObjectId; name: string }[]).map((i) => ({ _id: String(i._id), name: i.name })),
      influencerIds: undefined,
      promoCodes: codesBy.get(String(r._id)) ?? [],
      stats: stats.get(String(r._id)) ?? { clicks: 0, schools: 0, paid: 0, revenue: 0, conversion: 0 },
    }));
    return ok({ data, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load campaigns.");
  }
}

export async function POST(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const input = campaignSchema.parse(await req.json().catch(() => null));
    await connectDB();
    if (input.influencerIds.length && (await PartnerInfluencer.countDocuments({ _id: { $in: input.influencerIds } })) !== new Set(input.influencerIds).size) {
      throw new PartnerError("One of the selected partners no longer exists.");
    }
    const campaign = await PartnerCampaign.create({
      name: input.name,
      description: input.description,
      startDate: input.startDate,
      endDate: input.endDate,
      influencerIds: [...new Set(input.influencerIds)],
      createdBy: gate.admin.id,
      createdByName: gate.admin.name,
    });
    if (input.promoCodeIds.length) await PartnerPromoCode.updateMany({ _id: { $in: input.promoCodeIds } }, { $set: { campaignId: campaign._id } });
    clearPartnerCache();
    return ok({ message: `Campaign "${campaign.name}" created.`, data: { _id: String(campaign._id) } }, 201);
  } catch (err) {
    return handleError(err, "Failed to create the campaign.");
  }
}
