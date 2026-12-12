import type { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { escapeRegex } from "@/lib/helpers";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { influencerTotals } from "@/lib/partners/analytics";
import { handleError, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";

// GET /api/superadmin/partners/influencers?status=&search=&page=&limit=
//     ?minimal=1 -> just { _id, name, email, status } for pickers (max 500).
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const filter: Record<string, unknown> = {};
    const status = sp.get("status");
    if (status === "active" || status === "inactive") filter.status = status;
    const search = sp.get("search")?.trim();
    if (search) {
      const q = { $regex: escapeRegex(search), $options: "i" };
      filter.$or = [{ name: q }, { email: q }, { city: q }];
    }

    if (sp.get("minimal") === "1") {
      const rows = await PartnerInfluencer.find(filter).sort({ name: 1 }).limit(500).select("name email status").lean();
      return ok({ data: rows });
    }

    const { page, limit, skip } = pageParams(sp);
    const [rows, total] = await Promise.all([
      PartnerInfluencer.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select("name email phone city primaryPlatform followers status lastLoginAt createdAt").lean(),
      PartnerInfluencer.countDocuments(filter),
    ]);
    const ids = rows.map((r) => r._id as Types.ObjectId);
    const [totals, codes] = await Promise.all([influencerTotals(ids), PartnerPromoCode.find({ influencerId: { $in: ids } }).select("code influencerId status").lean()]);
    const codesBy = new Map<string, string[]>();
    for (const c of codes) {
      const k = String(c.influencerId);
      codesBy.set(k, [...(codesBy.get(k) ?? []), c.code]);
    }
    const data = rows.map((r) => ({ ...r, codes: codesBy.get(String(r._id)) ?? [], totals: totals.get(String(r._id)) }));
    return ok({ data, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load partners.");
  }
}
