import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { clearPartnerCache } from "@/lib/partners/cache";
import { fail, handleError, isObjectId, ok, PartnerError } from "@/lib/partners/http";
import { campaignSchema } from "@/lib/partners/validation";
import { PartnerCampaign } from "@/models/partners/PartnerCampaign";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import { PartnerEvent } from "@/models/partners/PartnerEvent";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";

type Ctx = { params: Promise<{ id: string }> };

// PATCH  /api/superadmin/partners/campaigns/:id  { action: "edit", data } | { action: "archive" | "unarchive" }
// DELETE /api/superadmin/partners/campaigns/:id  (only campaigns with no tracked activity; archive the rest)
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit"), data: campaignSchema }),
  z.object({ action: z.enum(["archive", "unarchive"]) }),
]);

export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Campaign not found.", 404);
    const body = actionSchema.parse(await req.json().catch(() => null));
    await connectDB();
    const campaign = await PartnerCampaign.findById(id);
    if (!campaign) return fail("Campaign not found.", 404);

    if (body.action !== "edit") {
      campaign.isArchived = body.action === "archive";
      await campaign.save();
      clearPartnerCache();
      return ok({ message: body.action === "archive" ? "Campaign archived." : "Campaign restored." });
    }

    const input = body.data;
    const influencerIds = [...new Set(input.influencerIds)];
    if (influencerIds.length && (await PartnerInfluencer.countDocuments({ _id: { $in: influencerIds } })) !== influencerIds.length) {
      throw new PartnerError("One of the selected partners no longer exists.");
    }
    const endMoved = campaign.endDate.getTime() !== input.endDate.getTime();
    Object.assign(campaign, { name: input.name, description: input.description, startDate: input.startDate, endDate: input.endDate, influencerIds });
    if (endMoved) campaign.endingNotifiedAt = null; // re-arm the "ending soon" alert
    await campaign.save();
    // Codes: exactly the selected ones belong to this campaign now.
    await PartnerPromoCode.updateMany({ campaignId: campaign._id, _id: { $nin: input.promoCodeIds } }, { $set: { campaignId: null } });
    if (input.promoCodeIds.length) await PartnerPromoCode.updateMany({ _id: { $in: input.promoCodeIds } }, { $set: { campaignId: campaign._id } });
    clearPartnerCache();
    return ok({ message: "Campaign updated." });
  } catch (err) {
    return handleError(err, "Failed to update the campaign.");
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Campaign not found.", 404);
    await connectDB();
    if (await PartnerEvent.exists({ campaignId: id })) throw new PartnerError("This campaign already has tracked activity. Archive it instead, to keep its history.", 409);
    const deleted = await PartnerCampaign.findByIdAndDelete(id);
    if (!deleted) return fail("Campaign not found.", 404);
    await PartnerPromoCode.updateMany({ campaignId: id }, { $set: { campaignId: null } });
    clearPartnerCache();
    return ok({ message: "Campaign deleted." });
  } catch (err) {
    return handleError(err, "Failed to delete the campaign.");
  }
}
