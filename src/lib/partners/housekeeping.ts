import { connectDB } from "@/lib/db";
import { PartnerSettings } from "@/models/partners/PartnerSettings";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import { PartnerCampaign } from "@/models/partners/PartnerCampaign";
import { getPartnerSettings } from "./settings";
import { notifyAdmins, notifyInfluencer } from "./notify";

// Time-based Partner upkeep (this app has no cron): marks promo codes past
// their expiry as expired and raises the "promo code expired" / "campaign
// ending" alerts. Runs lazily when Super Admins open Partner pages, at
// most once every 10 minutes across all instances (an atomic claim on the
// settings document), and never throws.

const INTERVAL_MS = 10 * 60 * 1000;

export async function runPartnerHousekeeping(): Promise<void> {
  try {
    await connectDB();
    await getPartnerSettings(); // make sure the settings document exists
    const now = new Date();
    const claimed = await PartnerSettings.findOneAndUpdate(
      { key: "global", $or: [{ lastHousekeepingAt: null }, { lastHousekeepingAt: { $lt: new Date(now.getTime() - INTERVAL_MS) } }] },
      { $set: { lastHousekeepingAt: now } },
    );
    if (!claimed) return;

    const expired = await PartnerPromoCode.find({ status: "active", expiresAt: { $ne: null, $lt: now } }).select("code influencerId").limit(200).lean();
    if (expired.length) {
      await PartnerPromoCode.updateMany({ _id: { $in: expired.map((c) => c._id) } }, { $set: { status: "expired", expiredNotifiedAt: now } });
      for (const c of expired) {
        await notifyAdmins({ type: "promo_expired", title: `Promo code ${c.code} expired`, link: "/super-admin/partners/promo-codes" });
        if (c.influencerId) await notifyInfluencer(c.influencerId, { type: "promo_expired", title: `Your promo code ${c.code} has expired`, body: "Contact EduNivo for a new one.", link: "/partner" });
      }
    }

    const { campaignEndingAlertDays } = await getPartnerSettings();
    const ending = await PartnerCampaign.find({
      isArchived: false,
      endingNotifiedAt: null,
      endDate: { $gte: now, $lte: new Date(now.getTime() + campaignEndingAlertDays * 86_400_000) },
    })
      .select("name endDate")
      .limit(50)
      .lean();
    if (ending.length) {
      await PartnerCampaign.updateMany({ _id: { $in: ending.map((c) => c._id) } }, { $set: { endingNotifiedAt: now } });
      for (const c of ending) {
        const days = Math.max(0, Math.ceil((new Date(c.endDate).getTime() - now.getTime()) / 86_400_000));
        await notifyAdmins({ type: "campaign_ending", title: `Campaign "${c.name}" ends ${days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`}`, link: "/super-admin/partners/campaigns" });
      }
    }
  } catch (err) {
    console.error("[partners] housekeeping failed", err);
  }
}
