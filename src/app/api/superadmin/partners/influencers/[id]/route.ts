import { z } from "zod";
import { connectDB } from "@/lib/db";
import { generatePassword } from "@/lib/helpers";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { getInfluencerStats } from "@/lib/partners/analytics";
import { clearPartnerCache } from "@/lib/partners/cache";
import { sendCredentialsResetEmail } from "@/lib/partners/emails";
import { fail, handleError, isObjectId, ok, siteOrigin } from "@/lib/partners/http";
import { serializePromoCode } from "@/lib/partners/promoCodes";
import { deleteInfluencer } from "@/lib/partners/influencers";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import { PartnerAttribution } from "@/models/partners/PartnerAttribution";
import { PartnerCommission } from "@/models/partners/PartnerCommission";
import { PartnerWithdrawRequest } from "@/models/partners/PartnerWithdrawRequest";
import "@/models/partners/PartnerCampaign";

type Ctx = { params: Promise<{ id: string }> };

// GET   /api/superadmin/partners/influencers/:id -- profile, codes, stats, schools, money
// PATCH /api/superadmin/partners/influencers/:id -- { action: "activate" | "deactivate" | "reset_password" }
// DELETE (below) -- inactive partners only
export async function GET(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Partner not found.", 404);
    await connectDB();
    const influencer = await PartnerInfluencer.findById(id).lean();
    if (!influencer) return fail("Partner not found.", 404);
    const [codes, stats, schools, commissions, withdrawals] = await Promise.all([
      PartnerPromoCode.find({ influencerId: id }).sort({ createdAt: -1 }).populate("campaignId", "name").lean(),
      getInfluencerStats(influencer._id),
      PartnerAttribution.find({ influencerId: id }).sort({ createdAt: -1 }).limit(50).select("schoolName code source paymentsCount totalRevenue firstPaidAt createdAt").lean(),
      PartnerCommission.find({ influencerId: id }).sort({ createdAt: -1 }).limit(20).select("schoolName code kind baseAmount amount status createdAt").lean(),
      PartnerWithdrawRequest.find({ influencerId: id }).sort({ createdAt: -1 }).limit(20).select("requestNo amount method status transactionRef createdAt").lean(),
    ]);
    return ok({ data: { influencer, codes: codes.map((c) => serializePromoCode(c as never)), stats, schools, commissions, withdrawals } });
  } catch (err) {
    return handleError(err, "Failed to load the partner.");
  }
}

const actionSchema = z.object({ action: z.enum(["activate", "deactivate", "reset_password"]) });

export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Partner not found.", 404);
    const { action } = actionSchema.parse(await req.json().catch(() => null));
    await connectDB();
    const influencer = await PartnerInfluencer.findById(id);
    if (!influencer) return fail("Partner not found.", 404);

    if (action === "activate") influencer.status = "active";
    if (action === "deactivate") {
      influencer.status = "inactive";
      influencer.tokenVersion += 1; // signs them out everywhere
    }
    let password = "";
    if (action === "reset_password") {
      password = generatePassword(10);
      influencer.password = password;
      influencer.mustChangePassword = true;
      influencer.tokenVersion += 1;
    }
    await influencer.save();
    if (password) await sendCredentialsResetEmail(influencer.email, { name: influencer.name, password, loginUrl: `${siteOrigin(req)}/partner/login` });
    clearPartnerCache();
    const message = action === "reset_password" ? "New password emailed to the partner." : action === "activate" ? "Partner activated." : "Partner deactivated and signed out.";
    // Shown once to the Super Admin (same as a school's generated admin password).
    return ok({ message, ...(password ? { data: { email: influencer.email, temporaryPassword: password } } : {}) });
  } catch (err) {
    return handleError(err, "Failed to update the partner.");
  }
}

// DELETE /api/superadmin/partners/influencers/:id -- permanently delete an INACTIVE partner
// with nothing left to settle (see lib/partners/influencers.ts for what is kept).
export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Partner not found.", 404);
    const result = await deleteInfluencer(id);
    return ok({ message: `${result.name} was deleted.`, data: result });
  } catch (err) {
    return handleError(err, "Failed to delete the partner.");
  }
}
