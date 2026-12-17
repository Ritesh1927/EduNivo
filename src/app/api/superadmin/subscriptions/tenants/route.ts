import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { effectiveSubStatus } from "@/lib/subscriptions/core";
import { escapeRegex, handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { Admin } from "@/models/Admin";
import { SubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";

// GET /api/superadmin/subscriptions/tenants?q=&status=&page= -- every school
// (each school admin account is one tenant) with its subscription summary.
// status: all | none | active | trial | expiring | expired | suspended | cancelled | unpaid
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp, 20);
    const q = (sp.get("q") || "").trim();
    const status = sp.get("status") || "all";
    const now = new Date();
    const soon = new Date(Date.now() + 30 * 86_400_000);

    const filter: Record<string, unknown> = {};
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: "i" };
      filter.$or = [{ schoolName: rx }, { schoolCode: rx }, { email: rx }, { name: rx }];
    }
    if (status !== "all") {
      if (status === "none") {
        filter._id = { $nin: await SubSchoolSubscription.distinct("schoolId") };
      } else {
        const subFilter: Record<string, unknown> =
          status === "expiring" ? { status: { $in: ["active", "trial"] }, renewalDate: { $gte: now, $lte: soon } }
          : status === "expired" ? { $or: [{ status: "expired" }, { status: { $in: ["active", "trial"] }, renewalDate: { $lt: now } }] }
          : status === "active" ? { status: "active", renewalDate: { $gte: now } }
          : status === "trial" ? { status: "trial", renewalDate: { $gte: now } }
          : status === "unpaid" ? { paymentStatus: { $in: ["pending", "overdue", "partial"] } }
          : { status };
        filter._id = { $in: await SubSchoolSubscription.distinct("schoolId", subFilter) };
      }
    }

    const [total, admins, counts] = await Promise.all([
      Admin.countDocuments(filter),
      Admin.find(filter).select("schoolName schoolCode email name phone isActive createdAt").sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      SubSchoolSubscription.aggregate<{ _id: null; subscribed: number; unpaid: number; expiring: number }>([
        {
          $group: {
            _id: null,
            subscribed: { $sum: 1 },
            unpaid: { $sum: { $cond: [{ $in: ["$paymentStatus", ["pending", "overdue", "partial"]] }, 1, 0] } },
            expiring: { $sum: { $cond: [{ $and: [{ $in: ["$status", ["active", "trial"]] }, { $gte: ["$renewalDate", now] }, { $lte: ["$renewalDate", soon] }] }, 1, 0] } },
          },
        },
      ]),
    ]);
    const subs = await SubSchoolSubscription.find({ schoolId: { $in: admins.map((a) => a._id as Types.ObjectId) } })
      .select("schoolId packageName billingCycle negotiatedPrice originalPrice discountPercent renewalDate status paymentStatus months")
      .lean();
    const bySchool = new Map(subs.map((s) => [String(s.schoolId), s]));
    const data = admins.map((a) => {
      const s = bySchool.get(String(a._id));
      return {
        schoolId: String(a._id),
        schoolName: a.schoolName || "(unnamed school)",
        schoolCode: a.schoolCode || "",
        adminName: a.name,
        email: a.email,
        isActive: a.isActive !== false,
        joinedAt: (a as { createdAt?: Date }).createdAt ?? null,
        subscription: s ? { ...s, effectiveStatus: effectiveSubStatus(s) } : null,
      };
    });
    const c = counts[0];
    return ok({
      data,
      pagination: pageMeta(total, page, limit),
      totals: { schools: await Admin.estimatedDocumentCount(), subscribed: c?.subscribed || 0, unpaid: c?.unpaid || 0, expiring: c?.expiring || 0 },
    });
  } catch (err) {
    return handleError(err, "Failed to load schools.");
  }
}
