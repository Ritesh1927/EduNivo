import { requirePartner } from "@/lib/partners/auth";
import { effectiveCodeStatus, referralLink } from "@/lib/partners/codes";
import { handleError, ok, siteOrigin } from "@/lib/partners/http";
import { getPartnerSettings } from "@/lib/partners/settings";
import { profileSchema } from "@/lib/partners/validation";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";

// GET   /api/partners/me -- the signed-in partner's profile, own promo codes and links
// PATCH /api/partners/me -- update phone and payout details (never commission or codes)
export async function GET(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const me = gate.influencer;
    const origin = siteOrigin(req);
    const [codes, settings] = await Promise.all([PartnerPromoCode.find({ influencerId: me._id }).sort({ createdAt: -1 }).lean(), getPartnerSettings()]);
    return ok({
      data: {
        profile: {
          id: String(me._id),
          name: me.name,
          email: me.email,
          phone: me.phone,
          city: me.city,
          state: me.state,
          country: me.country,
          primaryPlatform: me.primaryPlatform,
          socials: me.socials,
          followers: me.followers,
          payout: me.payout,
          mustChangePassword: me.mustChangePassword,
          joinedAt: me.createdAt,
        },
        codes: codes.map((c) => ({
          _id: String(c._id),
          code: c.code,
          link: referralLink(origin, c.code),
          status: effectiveCodeStatus(c),
          discountType: c.discountType,
          discountValue: c.discountValue,
          commissionType: c.commissionType,
          commissionValue: c.commissionValue,
          commissionPlan: c.commissionPlan,
          renewalCommissionValue: c.renewalCommissionValue,
          usedCount: c.usedCount,
          usageLimit: c.usageLimit,
          expiresAt: c.expiresAt,
        })),
        minWithdrawal: settings.minWithdrawal,
      },
    });
  } catch (err) {
    return handleError(err, "Failed to load your profile.");
  }
}

export async function PATCH(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const input = profileSchema.parse(await req.json().catch(() => null));
    const me = gate.influencer;
    me.phone = input.phone;
    me.payout = input.payout;
    await me.save();
    return ok({ message: "Profile saved." });
  } catch (err) {
    return handleError(err, "Couldn't save your profile.");
  }
}
