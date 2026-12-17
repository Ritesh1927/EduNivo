import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { recurringRevenue, revenueByMonth } from "@/lib/subscriptions/metrics";
import { handleError, ok } from "@/lib/subscriptions/http";
import { SubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";
import { SubOrder } from "@/models/subscriptions/SubOrder";
import { SubPayment } from "@/models/subscriptions/SubPayment";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { SubHistory } from "@/models/subscriptions/SubHistory";

// GET ?months=6|12|24 -- revenue, plan mix, add-on performance, renewals and churn.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const m = Number(new URL(req.url).searchParams.get("months"));
    const months = [3, 6, 12, 24].includes(m) ? m : 12;
    const now = new Date();
    const since = new Date();
    since.setMonth(since.getMonth() - months);
    const day = 86_400_000;
    const [rr, revenue, mix, topAddons, methods, funnel, discounts, renewals, churn, newSubs, topSchools] = await Promise.all([
      recurringRevenue(),
      revenueByMonth(months),
      SubSchoolSubscription.aggregate<{ _id: string; schools: number; revenue: number }>([
        { $match: { status: { $in: ["active", "trial"] } } },
        { $group: { _id: "$packageName", schools: { $sum: 1 }, revenue: { $sum: { $divide: ["$negotiatedPrice", { $max: ["$months", 1] }] } } } },
        { $sort: { schools: -1 } },
      ]),
      SubOrder.aggregate<{ _id: string; name: string; orders: number; revenue: number }>([
        { $match: { kind: "addon", status: "activated", activatedAt: { $gte: since } } },
        { $unwind: "$items" },
        { $group: { _id: "$items.featureKey", name: { $first: "$items.name" }, orders: { $sum: 1 }, revenue: { $sum: "$items.unitPrice" } } },
        { $sort: { revenue: -1 } },
        { $limit: 8 },
      ]),
      SubPayment.aggregate<{ _id: string; amount: number; n: number }>([{ $match: { status: "captured", paidAt: { $gte: since } } }, { $group: { _id: "$method", amount: { $sum: "$amount" }, n: { $sum: 1 } } }, { $sort: { amount: -1 } }]),
      SubOrder.aggregate<{ _id: string; n: number }>([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
      SubSchoolSubscription.aggregate<{ avg: number; total: number }>([
        { $match: { status: { $ne: "cancelled" }, originalPrice: { $gt: 0 } } },
        { $group: { _id: null, avg: { $avg: "$discountPercent" }, total: { $sum: "$discountAmount" } } },
      ]),
      Promise.all([30, 60, 90].map((d) => SubSchoolSubscription.countDocuments({ status: { $in: ["active", "trial"] }, renewalDate: { $gte: now, $lte: new Date(Date.now() + d * day) } }))),
      SubHistory.countDocuments({ action: "updated", summary: { $regex: "→ cancelled" }, createdAt: { $gte: since } }),
      SubHistory.countDocuments({ action: "assigned", createdAt: { $gte: since } }),
      SubPayment.aggregate<{ _id: string; name: string; amount: number }>([
        { $match: { status: "captured", paidAt: { $gte: since } } },
        { $group: { _id: "$schoolId", name: { $first: "$schoolName" }, amount: { $sum: "$amount" } } },
        { $sort: { amount: -1 } },
        { $limit: 8 },
      ]),
    ]);
    const activeSchools = mix.reduce((s, x) => s + x.schools, 0);
    const funnelBy = Object.fromEntries(funnel.map((f) => [f._id, f.n]));
    const placed = funnel.reduce((s, f) => s + f.n, 0);
    return ok({
      data: {
        months,
        mrr: rr.mrr,
        arr: Math.round(rr.mrr * 12),
        subMrr: rr.subMrr,
        addonMrr: rr.addonMrr,
        arpa: activeSchools ? Math.round(rr.mrr / activeSchools) : 0,
        collected: revenue.reduce((s, r) => s + r.total, 0),
        revenue,
        mix: mix.map((x) => ({ name: x._id, schools: x.schools, mrr: Math.round(x.revenue) })),
        topAddons: topAddons.map((a) => ({ key: a._id, name: a.name, orders: a.orders, revenue: a.revenue })),
        methods: methods.map((x) => ({ method: x._id, amount: x.amount, count: x.n })),
        funnel: { placed, activated: funnelBy.activated || 0, cancelled: funnelBy.cancelled || 0, refunded: funnelBy.refunded || 0, open: (funnelBy.pending || 0) + (funnelBy.payment_pending || 0) + (funnelBy.paid || 0) + (funnelBy.verified || 0) },
        avgDiscount: Math.round((discounts[0]?.avg || 0) * 10) / 10,
        totalDiscount: Math.round(discounts[0]?.total || 0),
        renewals: { d30: renewals[0], d60: renewals[1], d90: renewals[2] },
        churned: churn,
        newSubscriptions: newSubs,
        activeLicenses: await SubLicense.countDocuments({ status: "active" }),
        topSchools: topSchools.map((s) => ({ schoolId: String(s._id), name: s.name, amount: s.amount })),
      },
    });
  } catch (err) {
    return handleError(err, "Failed to load analytics.");
  }
}
