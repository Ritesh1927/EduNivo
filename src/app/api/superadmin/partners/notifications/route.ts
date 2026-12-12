import { connectDB } from "@/lib/db";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { runPartnerHousekeeping } from "@/lib/partners/housekeeping";
import { handleError, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { PartnerNotification } from "@/models/partners/PartnerNotification";

// GET   /api/superadmin/partners/notifications  -- admin alerts (paginated)
// PATCH /api/superadmin/partners/notifications  -- mark all as read for this admin
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    await runPartnerHousekeeping();
    const { page, limit, skip } = pageParams(new URL(req.url).searchParams, 10);
    const filter = { audience: "admin" as const };
    const [rows, total, unread] = await Promise.all([
      PartnerNotification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      PartnerNotification.countDocuments(filter),
      PartnerNotification.countDocuments({ ...filter, readBy: { $ne: gate.admin.id } }),
    ]);
    const data = rows.map((n) => ({ _id: String(n._id), type: n.type, title: n.title, body: n.body, link: n.link, createdAt: n.createdAt, read: n.readBy.some((id) => String(id) === gate.admin.id) }));
    return ok({ data, unread, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load notifications.");
  }
}

export async function PATCH(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    await PartnerNotification.updateMany({ audience: "admin", readBy: { $ne: gate.admin.id } }, { $addToSet: { readBy: gate.admin.id } });
    return ok({ message: "All caught up." });
  } catch (err) {
    return handleError(err);
  }
}
