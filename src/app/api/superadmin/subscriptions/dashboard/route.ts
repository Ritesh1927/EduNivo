import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { ensureCatalog, getSubSettings, sweepExpiredLicenses } from "@/lib/subscriptions/core";
import { recurringRevenue, revenueByMonth } from "@/lib/subscriptions/metrics";
import { handleError, ok } from "@/lib/subscriptions/http";
import { Admin } from "@/models/Admin";
import { SubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";
import { SubOrder } from "@/models/subscriptions/SubOrder";
import { SubPayment } from "@/models/subscriptions/SubPayment";
import { SubInvoice } from "@/models/subscriptions/SubInvoice";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { SubNotification } from "@/models/subscriptions/SubNotification";
import { SubPackage } from "@/models/subscriptions/SubPackage";
import { SubFeature } from "@/models/subscriptions/SubFeature";
import { SubUpgradeRequest } from "@/models/subscriptions/SubUpgradeRequest";

// GET /api/superadmin/subscriptions/dashboard -- KPIs and work queues.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await ensureCatalog();
    await connectDB();
    await sweepExpiredLicenses();
    const now = new Date();
    const soon = new Date(Date.now() + 30 * 86_400_000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const [
      schools, statusCounts, rr, trend, monthRevenue, allRevenue, openOrders, toActivate, due, activeLicenses, expiring, recentOrders, feed, packages, features, settings, mix,
    ] = await Promise.all([
      Admin.estimatedDocumentCount(),
      SubSchoolSubscription.aggregate<{ _id: string; n: number }>([
        { $project: { s: { $cond: [{ $and: [{ $in: ["$status", ["active", "trial"]] }, { $lt: ["$renewalDate", now] }] }, "expired", "$status"] } } },
        { $group: { _id: "$s", n: { $sum: 1 } } },
      ]),
      recurringRevenue(),
      revenueByMonth(6),
      SubPayment.aggregate<{ total: number }>([{ $match: { status: "captured", paidAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
      SubPayment.aggregate<{ total: number }>([{ $match: { status: "captured" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
      SubOrder.countDocuments({ status: { $in: ["pending", "payment_pending"] } }),
      SubOrder.countDocuments({ status: { $in: ["paid", "verified"] } }),
      SubInvoice.aggregate<{ total: number; n: number; overdue: number }>([
        { $match: { status: "due" } },
        { $group: { _id: null, total: { $sum: "$total" }, n: { $sum: 1 }, overdue: { $sum: { $cond: [{ $lt: ["$dueDate", now] }, 1, 0] } } } },
      ]),
      SubLicense.countDocuments({ status: "active" }),
      SubSchoolSubscription.find({ status: { $in: ["active", "trial"] }, renewalDate: { $gte: now, $lte: soon } }).sort({ renewalDate: 1 }).limit(8).select("schoolId schoolName packageName renewalDate negotiatedPrice paymentStatus").lean(),
      SubOrder.find().sort({ createdAt: -1 }).limit(6).select("orderNo schoolName items total status createdAt").lean(),
      SubNotification.find({ audience: "admin" }).sort({ createdAt: -1 }).limit(8).lean(),
      SubPackage.countDocuments({ status: "published" }),
      SubFeature.countDocuments({ status: "active" }),
      getSubSettings(),
      SubSchoolSubscription.aggregate<{ _id: string; n: number; mrr: number }>([
        { $match: { status: { $in: ["active", "trial"] } } },
        { $group: { _id: "$packageName", n: { $sum: 1 }, mrr: { $sum: { $divide: ["$negotiatedPrice", { $max: ["$months", 1] }] } } } },
        { $sort: { n: -1 } },
      ]),
    ]);
    const by = Object.fromEntries(statusCounts.map((s) => [s._id, s.n]));
    const subscribed = statusCounts.reduce((s, c) => s + c.n, 0);
    return ok({
      data: {
        kpis: {
          schools,
          subscribed,
          unsubscribed: Math.max(0, schools - subscribed),
          active: by.active || 0,
          trial: by.trial || 0,
          expired: by.expired || 0,
          suspended: by.suspended || 0,
          cancelled: by.cancelled || 0,
          mrr: rr.mrr,
          arr: Math.round(rr.mrr * 12),
          addonMrr: rr.addonMrr,
          revenueThisMonth: monthRevenue[0]?.total || 0,
          revenueTotal: allRevenue[0]?.total || 0,
          openOrders,
          toActivate,
          dueAmount: due[0]?.total || 0,
          dueCount: due[0]?.n || 0,
          overdueCount: due[0]?.overdue || 0,
          activeLicenses,
          packages,
          features,
        },
        trend,
        mix: mix.map((m) => ({ name: m._id, schools: m.n, mrr: Math.round(m.mrr) })),
        expiring,
        recentOrders,
        feed,
        unreadFeed: await SubNotification.countDocuments({ audience: "admin", read: false }),
        upgradeRequests: await SubUpgradeRequest.find({ status: "open" }).sort({ createdAt: -1 }).limit(8).lean(),
        enforceFeatureAccess: settings.enforceFeatureAccess,
      },
    });
  } catch (err) {
    return handleError(err, "Failed to load the subscription dashboard.");
  }
}
