import { requirePartner } from "@/lib/partners/auth";
import { handleError, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { PartnerNotification } from "@/models/partners/PartnerNotification";

// GET   /api/partners/me/notifications?page= -- own notifications + unread count
// PATCH /api/partners/me/notifications       -- mark all as read
export async function GET(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const { page, limit, skip } = pageParams(new URL(req.url).searchParams, 15);
    const filter = { audience: "influencer" as const, influencerId: gate.influencer._id };
    const [rows, total, unread] = await Promise.all([
      PartnerNotification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select("type title body link readAt createdAt").lean(),
      PartnerNotification.countDocuments(filter),
      PartnerNotification.countDocuments({ ...filter, readAt: null }),
    ]);
    return ok({ data: rows, unread, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load notifications.");
  }
}


export async function PATCH(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    await PartnerNotification.updateMany({ audience: "influencer", influencerId: gate.influencer._id, readAt: null }, { $set: { readAt: new Date() } });
    return ok({ message: "All caught up." });
  } catch (err) {
    return handleError(err);
  }
}
