import { connectDB } from "@/lib/db";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { PartnerWallet, PartnerWalletTransaction } from "@/models/partners/PartnerWallet";
import { PartnerWithdrawRequest } from "@/models/partners/PartnerWithdrawRequest";
import { PartnerCommission } from "@/models/partners/PartnerCommission";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import { PartnerAttribution } from "@/models/partners/PartnerAttribution";
import { PartnerCampaign } from "@/models/partners/PartnerCampaign";
import { PartnerApplication } from "@/models/partners/PartnerApplication";
import { PartnerNotification } from "@/models/partners/PartnerNotification";
import { PartnerCodeRequest } from "@/models/partners/PartnerCodeRequest";
import { PartnerError } from "./http";
import { roundMoney } from "./codes";
import { clearPartnerCache } from "./cache";

const inr = (n: number) => `₹${roundMoney(n).toLocaleString("en-IN")}`;

/**
 * Permanently deletes an INACTIVE partner with nothing left to settle.
 *
 * Removed: the account (login), wallet + ledger, notifications, code requests, unused promo codes.
 * Kept for records: commissions, payouts and referral events ("Removed partner").
 * Used promo codes are disabled and unassigned, and referred schools are
 * detached, so no future renewal can create commission for a deleted account.
 */
export async function deleteInfluencer(id: string) {
  await connectDB();
  const influencer = await PartnerInfluencer.findById(id);
  if (!influencer) throw new PartnerError("Partner not found.", 404);
  if (influencer.status !== "inactive") throw new PartnerError("Deactivate this partner before deleting them.", 409);

  const [wallet, openWithdrawal, pendingCommission] = await Promise.all([
    PartnerWallet.findOne({ influencerId: id }).lean(),
    PartnerWithdrawRequest.exists({ influencerId: id, status: { $in: ["pending", "approved"] } }),
    PartnerCommission.exists({ influencerId: id, status: "pending" }),
  ]);
  if (openWithdrawal) throw new PartnerError("This partner has a withdrawal in progress. Pay or reject it first.", 409);
  if (pendingCommission) throw new PartnerError("This partner has commission waiting for review. Approve or reject it first.", 409);
  const owed = roundMoney((wallet?.available ?? 0) + (wallet?.onHold ?? 0) + (wallet?.pending ?? 0));
  if (owed > 0) throw new PartnerError(`This partner still has ${inr(owed)} in their wallet. Pay it out before deleting.`, 409);

  const [unusedCodes, usedCodes] = await Promise.all([
    PartnerPromoCode.deleteMany({ influencerId: id, usedCount: 0 }),
    PartnerPromoCode.updateMany({ influencerId: id }, { $set: { influencerId: null, status: "disabled", notes: `Partner ${influencer.name} was deleted.` } }),
  ]);
  await Promise.all([
    PartnerAttribution.updateMany({ influencerId: id }, { $set: { influencerId: null } }),
    PartnerCampaign.updateMany({ influencerIds: id }, { $pull: { influencerIds: influencer._id } }),
    PartnerApplication.updateMany({ influencerId: id }, { $set: { influencerId: null } }),
    PartnerWallet.deleteOne({ influencerId: id }),
    PartnerWalletTransaction.deleteMany({ influencerId: id }),
    PartnerNotification.deleteMany({ influencerId: id }),
    PartnerCodeRequest.deleteMany({ influencerId: id }),
  ]);
  await influencer.deleteOne();
  clearPartnerCache();
  return { name: influencer.name, codesDeleted: unusedCodes.deletedCount, codesDisabled: usedCodes.modifiedCount };
}
