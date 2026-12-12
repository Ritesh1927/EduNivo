import { z } from "zod";
import { connectDB } from "@/lib/db";
import { escapeRegex } from "@/lib/helpers";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { handleError, isObjectId, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { bulkCreatePromoCodes, createPromoCode, serializePromoCode } from "@/lib/partners/promoCodes";
import { promoCodeBulkSchema, promoCodeCreateSchema } from "@/lib/partners/validation";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import "@/models/partners/PartnerInfluencer";
import "@/models/partners/PartnerCampaign";

// GET  /api/superadmin/partners/promo-codes?status=&search=&influencerId=&campaignId=&page=
// POST /api/superadmin/partners/promo-codes  { mode: "single", ... } | { mode: "bulk", prefix, count, ... }
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp);
    const now = new Date();
    const filter: Record<string, unknown> = {};
    // Status filters match what the table shows (an "active" code past its date counts as expired).
    const status = sp.get("status");
    if (status === "active") Object.assign(filter, { status: "active", $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }] });
    if (status === "expired") filter.$or = [{ status: "expired" }, { status: "active", expiresAt: { $ne: null, $lte: now } }];
    if (status === "disabled") filter.status = "disabled";
    const search = sp.get("search")?.trim();
    if (search) filter.code = { $regex: escapeRegex(search.toUpperCase()) };
    const influencerId = sp.get("influencerId");
    if (isObjectId(influencerId)) filter.influencerId = influencerId;
    const campaignId = sp.get("campaignId");
    if (isObjectId(campaignId)) filter.campaignId = campaignId;

    const [rows, total] = await Promise.all([
      PartnerPromoCode.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("influencerId", "name").populate("campaignId", "name").lean(),
      PartnerPromoCode.countDocuments(filter),
    ]);
    return ok({ data: rows.map((r) => serializePromoCode(r as never)), pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load promo codes.");
  }
}

const bodySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("single"), data: promoCodeCreateSchema }),
  z.object({ mode: z.literal("bulk"), data: promoCodeBulkSchema }),
]);

export async function POST(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const body = bodySchema.parse(await req.json().catch(() => null));
    if (body.mode === "single") {
      const code = await createPromoCode(body.data, gate.admin);
      return ok({ message: `Promo code ${code.code} created.`, data: { code: code.code } }, 201);
    }
    const codes = await bulkCreatePromoCodes(body.data, gate.admin);
    return ok({ message: `${codes.length} promo codes created.`, data: { codes } }, 201);
  } catch (err) {
    return handleError(err, "Failed to create the promo code.");
  }
}
