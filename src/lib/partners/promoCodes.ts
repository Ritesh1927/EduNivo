import type { z } from "zod";
import { connectDB } from "@/lib/db";
import { PartnerPromoCode, type IPartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { PartnerCampaign } from "@/models/partners/PartnerCampaign";
import type { promoCodeBulkSchema, promoCodeCreateSchema, promoCodeEditSchema } from "./validation";
import { PartnerError } from "./http";
import { effectiveCodeStatus, randomSuffix, suggestCode } from "./codes";
import { notifyInfluencer } from "./notify";
import { clearPartnerCache } from "./cache";
import type { PartnerAdmin } from "./adminAuth";

// Promo code administration (Super Admin only): create, bulk create, edit,
// disable / enable, expire, renew, duplicate, delete. The code string
// itself never changes once created, because it lives in shared links.

type Terms = z.infer<typeof promoCodeEditSchema>;

async function checkRefs(influencerId: string | null, campaignId: string | null) {
  if (influencerId && !(await PartnerInfluencer.exists({ _id: influencerId }))) throw new PartnerError("That partner no longer exists.");
  if (campaignId && !(await PartnerCampaign.exists({ _id: campaignId }))) throw new PartnerError("That campaign no longer exists.");
}

function termFields(t: Terms) {
  return {
    influencerId: t.influencerId,
    campaignId: t.campaignId,
    discountType: t.discountType,
    discountValue: t.discountValue,
    commissionType: t.commissionType,
    commissionValue: t.commissionValue,
    commissionPlan: t.commissionPlan,
    renewalCommissionValue: t.commissionPlan === "lifetime" ? t.renewalCommissionValue : null,
    usageLimit: t.usageLimit,
    expiresAt: t.expiresAt,
    notes: t.notes,
  };
}

async function uniqueCode(base: string): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const candidate = i === 0 && base ? base : suggestCode(base || "EDU");
    if (!(await PartnerPromoCode.exists({ code: candidate }))) return candidate;
  }
  throw new PartnerError("Couldn't generate a unique code. Try again.", 409);
}

async function announce(code: Pick<IPartnerPromoCode, "code" | "influencerId">) {
  if (code.influencerId) await notifyInfluencer(code.influencerId, { type: "promo_assigned", title: `Promo code ${code.code} assigned`, body: "It's now on your dashboard with its referral link.", link: "/partner" });
}

export async function createPromoCode(input: z.infer<typeof promoCodeCreateSchema>, admin: PartnerAdmin, opts: { announce?: boolean } = {}) {
  await connectDB();
  await checkRefs(input.influencerId, input.campaignId);
  let base = input.code;
  if (!base && input.influencerId) {
    const owner = await PartnerInfluencer.findById(input.influencerId).select("name").lean();
    base = owner ? suggestCode(owner.name) : "";
  }
  if (input.code && (await PartnerPromoCode.exists({ code: input.code }))) throw new PartnerError(`${input.code} is already taken.`, 409);
  const code = await PartnerPromoCode.create({ code: await uniqueCode(base), ...termFields(input), createdBy: admin.id, createdByName: admin.name });
  if (opts.announce !== false) await announce(code);
  clearPartnerCache();
  return code;
}

export async function bulkCreatePromoCodes(input: z.infer<typeof promoCodeBulkSchema>, admin: PartnerAdmin) {
  await connectDB();
  await checkRefs(input.influencerId, input.campaignId);
  const wanted = new Set<string>();
  while (wanted.size < input.count * 2) wanted.add(`${input.prefix}${randomSuffix(6)}`);
  const taken = new Set((await PartnerPromoCode.find({ code: { $in: [...wanted] } }).select("code").lean()).map((c) => c.code));
  const codes = [...wanted].filter((c) => !taken.has(c)).slice(0, input.count);
  const docs = await PartnerPromoCode.insertMany(codes.map((code) => ({ code, ...termFields(input), createdBy: admin.id, createdByName: admin.name })));
  if (input.influencerId) {
    await notifyInfluencer(input.influencerId, { type: "promo_assigned", title: `${docs.length} promo codes assigned`, link: "/partner" });
  }
  clearPartnerCache();
  return docs.map((d) => d.code);
}

async function load(id: string) {
  await connectDB();
  const code = await PartnerPromoCode.findById(id);
  if (!code) throw new PartnerError("Promo code not found.", 404);
  return code;
}

export async function editPromoCode(id: string, input: Terms) {
  const code = await load(id);
  await checkRefs(input.influencerId, input.campaignId);
  const reassigned = String(code.influencerId ?? "") !== String(input.influencerId ?? "");
  Object.assign(code, termFields(input));
  // A new future expiry (or none) brings an expired-by-date code back; disabled stays disabled.
  if (code.status === "expired" && (!code.expiresAt || code.expiresAt.getTime() > Date.now())) code.status = "active";
  await code.save();
  if (reassigned) await announce(code);
  clearPartnerCache();
  return code;
}

export async function setPromoCodeState(id: string, action: "disable" | "enable" | "expire" | "renew", expiresAt?: Date | null) {
  const code = await load(id);
  if (action === "disable") code.status = "disabled";
  if (action === "enable") {
    if (code.expiresAt && code.expiresAt.getTime() < Date.now()) throw new PartnerError("This code is past its expiry date. Renew it instead.");
    code.status = "active";
  }
  if (action === "expire") {
    code.status = "expired";
    code.expiresAt = new Date();
  }
  if (action === "renew") {
    if (expiresAt && expiresAt.getTime() <= Date.now()) throw new PartnerError("Choose an expiry date in the future.");
    code.expiresAt = expiresAt ?? null;
    code.status = "active";
    code.expiredNotifiedAt = null;
  }
  await code.save();
  clearPartnerCache();
  return code;
}

export async function duplicatePromoCode(id: string, newCode: string, admin: PartnerAdmin) {
  const source = await load(id);
  if (newCode && (await PartnerPromoCode.exists({ code: newCode }))) throw new PartnerError(`${newCode} is already taken.`, 409);
  const base = newCode || source.code.replace(/[A-Z0-9]{0,4}$/, "").slice(0, 16) || "EDU";
  const copy = await PartnerPromoCode.create({
    code: newCode || (await uniqueCode(`${base}${randomSuffix(3)}`)),
    influencerId: source.influencerId,
    campaignId: source.campaignId,
    discountType: source.discountType,
    discountValue: source.discountValue,
    commissionType: source.commissionType,
    commissionValue: source.commissionValue,
    commissionPlan: source.commissionPlan,
    renewalCommissionValue: source.renewalCommissionValue,
    usageLimit: source.usageLimit,
    expiresAt: source.expiresAt && source.expiresAt.getTime() > Date.now() ? source.expiresAt : null,
    notes: source.notes,
    createdBy: admin.id,
    createdByName: admin.name,
  });
  await announce(copy);
  clearPartnerCache();
  return copy;
}

export async function deletePromoCode(id: string) {
  const code = await load(id);
  if (code.usedCount > 0) throw new PartnerError("This code has already brought in schools, so it can't be deleted. Disable it instead.", 409);
  await code.deleteOne();
  clearPartnerCache();
}

/** Shape sent to the admin UI. Expects influencerId / campaignId populated with { name }. */
export function serializePromoCode(c: IPartnerPromoCode | (Record<string, unknown> & IPartnerPromoCode)) {
  const raw = typeof (c as IPartnerPromoCode).toObject === "function" ? (c as IPartnerPromoCode).toObject() : c;
  const influencer = raw.influencerId as unknown as { _id: unknown; name?: string } | null;
  const campaign = raw.campaignId as unknown as { _id: unknown; name?: string } | null;
  return {
    _id: String(raw._id),
    code: raw.code,
    influencer: influencer && typeof influencer === "object" && "name" in influencer ? { _id: String(influencer._id), name: influencer.name } : null,
    campaign: campaign && typeof campaign === "object" && "name" in campaign ? { _id: String(campaign._id), name: campaign.name } : null,
    discountType: raw.discountType,
    discountValue: raw.discountValue,
    commissionType: raw.commissionType,
    commissionValue: raw.commissionValue,
    commissionPlan: raw.commissionPlan,
    renewalCommissionValue: raw.renewalCommissionValue,
    usageLimit: raw.usageLimit,
    usedCount: raw.usedCount,
    expiresAt: raw.expiresAt,
    status: raw.status,
    effectiveStatus: effectiveCodeStatus(raw),
    notes: raw.notes,
    createdByName: raw.createdByName,
    createdAt: raw.createdAt,
  };
}
