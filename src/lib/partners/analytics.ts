import mongoose, { type PipelineStage, type Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { School } from "@/models/School";
import { PartnerApplication } from "@/models/partners/PartnerApplication";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import { PartnerEvent } from "@/models/partners/PartnerEvent";
import { PartnerCommission } from "@/models/partners/PartnerCommission";
import { PartnerWithdrawRequest } from "@/models/partners/PartnerWithdrawRequest";
import { PartnerWallet } from "@/models/partners/PartnerWallet";
import { roundMoney } from "./codes";
import { cached } from "./cache";

// Partner analytics. Every number is one aggregation over indexed fields
// (no per-row queries). Admin results are cached for a minute.

const PAYMENT_TYPES = ["subscription_purchased", "renewal"];
export type AnalyticsRange = "30d" | "90d" | "12m" | "all";

function rangeStart(range: AnalyticsRange): Date | null {
  const now = Date.now();
  if (range === "30d") return new Date(now - 30 * 86_400_000);
  if (range === "90d") return new Date(now - 90 * 86_400_000);
  if (range === "12m") return new Date(new Date().getFullYear() - 1, new Date().getMonth() + 1, 1);
  return null;
}

/** "2026-03" keys for the last n months, oldest first. */
function lastMonths(n: number): { key: string; label: string }[] {
  const out = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push({ key: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`, label: m.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }) });
  }
  return out;
}

const countBy = (rows: { _id: string; n: number }[]) => Object.fromEntries(rows.map((r) => [r._id, r.n])) as Record<string, number>;

// ---- Super Admin --------------------------------------------------------------------

export function getAdminSummary() {
  return cached("admin-summary", 60_000, async () => {
    await connectDB();
    const now = new Date();
    const [apps, influencers, codesTotal, codesActive, revenueAgg, platformAgg, commissionAgg, withdrawAgg] = await Promise.all([
      PartnerApplication.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
      PartnerInfluencer.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
      PartnerPromoCode.countDocuments(),
      PartnerPromoCode.countDocuments({
        status: "active",
        $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }, { $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] }],
      }),
      PartnerEvent.aggregate<{ total: number }>([{ $match: { type: { $in: PAYMENT_TYPES } } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
      School.aggregate<{ total: number }>([{ $group: { _id: null, total: { $sum: "$license.totalAmount" } } }]),
      PartnerCommission.aggregate<{ _id: string; amount: number; paid: number }>([{ $group: { _id: "$status", amount: { $sum: "$amount" }, paid: { $sum: "$paidAmount" } } }]),
      PartnerWithdrawRequest.aggregate<{ _id: string; n: number; amount: number }>([{ $match: { status: { $in: ["pending", "approved"] } } }, { $group: { _id: "$status", n: { $sum: 1 }, amount: { $sum: "$amount" } } }]),
    ]);
    const a = countBy(apps);
    const inf = countBy(influencers);
    const comm = Object.fromEntries(commissionAgg.map((r) => [r._id, r]));
    const paidOut = commissionAgg.reduce((s, r) => s + (r.paid || 0), 0);
    return {
      applications: { total: Object.values(a).reduce((s, n) => s + n, 0), pending: (a.pending || 0) + (a.info_requested || 0), approved: a.approved || 0, rejected: a.rejected || 0 },
      influencers: { total: (inf.active || 0) + (inf.inactive || 0), active: inf.active || 0, inactive: inf.inactive || 0 },
      promoCodes: { total: codesTotal, active: codesActive },
      revenue: roundMoney(platformAgg[0]?.total || 0),
      partnerRevenue: roundMoney(revenueAgg[0]?.total || 0),
      commissionPaid: roundMoney(paidOut),
      pendingCommission: roundMoney(comm.pending?.amount || 0),
      payableCommission: roundMoney((comm.approved?.amount || 0) - (comm.approved?.paid || 0)),
      openWithdrawals: { count: withdrawAgg.reduce((s, r) => s + r.n, 0), amount: roundMoney(withdrawAgg.reduce((s, r) => s + r.amount, 0)) },
    };
  });
}

function topBy(field: "influencerId" | "campaignId" | "promoCodeId", from: Date | null, lookup: PipelineStage.Lookup["$lookup"] | null, limit = 5) {
  const match: Record<string, unknown> = { [field]: { $ne: null }, type: { $in: ["click", "school_created", ...PAYMENT_TYPES] } };
  if (from) match.createdAt = { $gte: from };
  const pipeline: PipelineStage[] = [
    { $match: match },
    {
      $group: {
        _id: `$${field}`,
        code: { $first: "$code" },
        clicks: { $sum: { $cond: [{ $eq: ["$type", "click"] }, 1, 0] } },
        schools: { $sum: { $cond: [{ $eq: ["$type", "school_created"] }, 1, 0] } },
        paid: { $sum: { $cond: [{ $eq: ["$type", "subscription_purchased"] }, 1, 0] } },
        revenue: { $sum: "$amount" },
      },
    },
    { $sort: { revenue: -1, schools: -1, clicks: -1 } },
    { $limit: limit },
  ];
  if (lookup) pipeline.push({ $lookup: lookup }, { $addFields: { ref: { $first: `$${lookup.as}` } } }, { $project: { [lookup.as as string]: 0 } });
  return PartnerEvent.aggregate(pipeline);
}

export function getAdminAnalytics(range: AnalyticsRange) {
  return cached(`admin-analytics:${range}`, 60_000, async () => {
    await connectDB();
    const from = rangeStart(range);
    const created = from ? { createdAt: { $gte: from } } : {};
    const months = lastMonths(12);
    const trendFrom = new Date(Number(months[0].key.slice(0, 4)), Number(months[0].key.slice(5)) - 1, 1);

    const [funnelRows, trendRows, topInfluencers, topCampaigns, topCodes, commissionTrend] = await Promise.all([
      PartnerEvent.aggregate<{ _id: string; n: number }>([{ $match: { influencerId: { $ne: null }, ...created } }, { $group: { _id: "$type", n: { $sum: 1 } } }]),
      PartnerEvent.aggregate<{ _id: { m: string; t: string }; n: number; amount: number }>([
        { $match: { createdAt: { $gte: trendFrom }, type: { $in: ["registration", "school_created", ...PAYMENT_TYPES] } } },
        { $group: { _id: { m: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, t: "$type" }, n: { $sum: 1 }, amount: { $sum: "$amount" } } },
      ]),
      topBy("influencerId", from, { from: "partner_influencers", localField: "_id", foreignField: "_id", as: "inf", pipeline: [{ $project: { name: 1, primaryPlatform: 1 } }] }),
      topBy("campaignId", from, { from: "partner_campaigns", localField: "_id", foreignField: "_id", as: "camp", pipeline: [{ $project: { name: 1, endDate: 1 } }] }),
      topBy("promoCodeId", from, null),
      PartnerCommission.aggregate<{ _id: string; amount: number }>([
        { $match: { createdAt: { $gte: trendFrom }, status: { $ne: "rejected" } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, amount: { $sum: "$amount" } } },
      ]),
    ]);

    const f = countBy(funnelRows);
    const byMonth = (type: string[], pick: "n" | "amount") => {
      const map = new Map<string, number>();
      for (const r of trendRows) if (type.includes(r._id.t)) map.set(r._id.m, (map.get(r._id.m) || 0) + r[pick]);
      return map;
    };
    const revenue = byMonth(PAYMENT_TYPES, "amount");
    const registrations = byMonth(["registration"], "n");
    const schools = byMonth(["school_created"], "n");
    const commission = new Map(commissionTrend.map((r) => [r._id, r.amount]));

    return {
      funnel: [
        { stage: "Clicks", value: f.click || 0 },
        { stage: "Registrations", value: f.registration || 0 },
        { stage: "Schools created", value: f.school_created || 0 },
        { stage: "Trial started", value: f.trial_started || 0 },
        { stage: "Paid", value: f.subscription_purchased || 0 },
      ],
      revenueTrend: months.map((m) => ({ label: m.label, revenue: roundMoney(revenue.get(m.key) || 0), commission: roundMoney(commission.get(m.key) || 0) })),
      monthlyRegistrations: months.map((m) => ({ label: m.label, registrations: registrations.get(m.key) || 0, schools: schools.get(m.key) || 0 })),
      topInfluencers: topInfluencers.map((r) => ({ id: String(r._id), name: r.ref?.name ?? "Removed partner", platform: r.ref?.primaryPlatform ?? "", clicks: r.clicks, schools: r.schools, paid: r.paid, revenue: roundMoney(r.revenue) })),
      topCampaigns: topCampaigns.map((r) => ({ id: String(r._id), name: r.ref?.name ?? "Removed campaign", clicks: r.clicks, schools: r.schools, paid: r.paid, revenue: roundMoney(r.revenue), conversion: r.clicks ? Math.round((r.schools / r.clicks) * 1000) / 10 : 0 })),
      topPromoCodes: topCodes.map((r) => ({ id: String(r._id), code: r.code, clicks: r.clicks, schools: r.schools, paid: r.paid, revenue: roundMoney(r.revenue) })),
    };
  });
}

/** Per-campaign tracking numbers for the Campaigns table (one aggregation for the whole page). */
export async function campaignStats(campaignIds: Types.ObjectId[]) {
  if (!campaignIds.length) return new Map<string, { clicks: number; schools: number; paid: number; revenue: number; conversion: number }>();
  const rows = await PartnerEvent.aggregate<{ _id: Types.ObjectId; clicks: number; schools: number; paid: number; revenue: number }>([
    { $match: { campaignId: { $in: campaignIds } } },
    {
      $group: {
        _id: "$campaignId",
        clicks: { $sum: { $cond: [{ $eq: ["$type", "click"] }, 1, 0] } },
        schools: { $sum: { $cond: [{ $eq: ["$type", "school_created"] }, 1, 0] } },
        paid: { $sum: { $cond: [{ $eq: ["$type", "subscription_purchased"] }, 1, 0] } },
        revenue: { $sum: "$amount" },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), { clicks: r.clicks, schools: r.schools, paid: r.paid, revenue: roundMoney(r.revenue), conversion: r.clicks ? Math.round((r.schools / r.clicks) * 1000) / 10 : 0 }]));
}

/** Per-influencer totals for the Influencers table (one aggregation per page). */
export async function influencerTotals(ids: Types.ObjectId[]) {
  if (!ids.length) return new Map<string, { clicks: number; schools: number; revenue: number; commission: number; available: number }>();
  const [events, commissions, wallets] = await Promise.all([
    PartnerEvent.aggregate<{ _id: Types.ObjectId; clicks: number; schools: number; revenue: number }>([
      { $match: { influencerId: { $in: ids } } },
      { $group: { _id: "$influencerId", clicks: { $sum: { $cond: [{ $eq: ["$type", "click"] }, 1, 0] } }, schools: { $sum: { $cond: [{ $eq: ["$type", "school_created"] }, 1, 0] } }, revenue: { $sum: "$amount" } } },
    ]),
    PartnerCommission.aggregate<{ _id: Types.ObjectId; amount: number }>([{ $match: { influencerId: { $in: ids }, status: { $ne: "rejected" } } }, { $group: { _id: "$influencerId", amount: { $sum: "$amount" } } }]),
    PartnerWallet.find({ influencerId: { $in: ids } }).select("influencerId available").lean(),
  ]);
  const ev = new Map(events.map((e) => [String(e._id), e]));
  const co = new Map(commissions.map((c) => [String(c._id), c.amount]));
  const wa = new Map(wallets.map((w) => [String(w.influencerId), w.available]));
  return new Map(
    ids.map((id) => {
      const k = String(id);
      const e = ev.get(k);
      return [k, { clicks: e?.clicks || 0, schools: e?.schools || 0, revenue: roundMoney(e?.revenue || 0), commission: roundMoney(co.get(k) || 0), available: roundMoney(wa.get(k) || 0) }];
    }),
  );
}

// ---- Partner Portal (one partner, own data only) -------------------------------------------

export async function getInfluencerStats(influencerId: Types.ObjectId) {
  await connectDB();
  const id = new mongoose.Types.ObjectId(String(influencerId));
  const months = lastMonths(6);
  const trendFrom = new Date(Number(months[0].key.slice(0, 4)), Number(months[0].key.slice(5)) - 1, 1);

  const [typeRows, visitors, trendRows, commissionRows, wallet, leaderboard, activeCount] = await Promise.all([
    PartnerEvent.aggregate<{ _id: string; n: number; amount: number }>([{ $match: { influencerId: id } }, { $group: { _id: "$type", n: { $sum: 1 }, amount: { $sum: "$amount" } } }]),
    PartnerEvent.distinct("visitorId", { influencerId: id, type: "click", visitorId: { $ne: "" } }),
    PartnerEvent.aggregate<{ _id: { m: string; t: string }; n: number; amount: number }>([
      { $match: { influencerId: id, createdAt: { $gte: trendFrom } } },
      { $group: { _id: { m: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, t: "$type" }, n: { $sum: 1 }, amount: { $sum: "$amount" } } },
    ]),
    PartnerCommission.aggregate<{ _id: string; amount: number }>([{ $match: { influencerId: id } }, { $group: { _id: "$status", amount: { $sum: "$amount" } } }]),
    PartnerWallet.findOne({ influencerId: id }).lean(),
    // Revenue per partner, to place this partner on the leaderboard (only the rank is returned).
    cached("leaderboard", 60_000, () =>
      PartnerEvent.aggregate<{ _id: Types.ObjectId; revenue: number; schools: number }>([
        { $match: { influencerId: { $ne: null }, type: { $in: ["school_created", ...PAYMENT_TYPES] } } },
        { $group: { _id: "$influencerId", revenue: { $sum: "$amount" }, schools: { $sum: { $cond: [{ $eq: ["$type", "school_created"] }, 1, 0] } } } },
      ]),
    ),
    PartnerInfluencer.countDocuments({ status: "active" }),
  ]);

  const t = Object.fromEntries(typeRows.map((r) => [r._id, r]));
  const revenue = (t.subscription_purchased?.amount || 0) + (t.renewal?.amount || 0);
  const mine = leaderboard.find((r) => String(r._id) === String(id));
  const myScore = { revenue: mine?.revenue || 0, schools: mine?.schools || 0 };
  const ahead = leaderboard.filter((r) => r.revenue > myScore.revenue || (r.revenue === myScore.revenue && r.schools > myScore.schools)).length;
  const c = Object.fromEntries(commissionRows.map((r) => [r._id, r.amount]));

  const series = (types: string[], pick: "n" | "amount") => {
    const map = new Map<string, number>();
    for (const r of trendRows) if (types.includes(r._id.t)) map.set(r._id.m, (map.get(r._id.m) || 0) + r[pick]);
    return map;
  };
  const clicksM = series(["click"], "n");
  const regsM = series(["registration"], "n");
  const schoolsM = series(["school_created"], "n");
  const revenueM = series(PAYMENT_TYPES, "amount");

  return {
    clicks: t.click?.n || 0,
    visitors: visitors.length,
    registrations: t.registration?.n || 0,
    schools: t.school_created?.n || 0,
    paidSchools: t.subscription_purchased?.n || 0,
    revenue: roundMoney(revenue),
    commission: {
      total: roundMoney((c.pending || 0) + (c.approved || 0) + (c.paid || 0)),
      pending: roundMoney(c.pending || 0),
      approved: roundMoney(c.approved || 0),
      paid: roundMoney(c.paid || 0),
    },
    wallet: {
      available: roundMoney(wallet?.available || 0),
      pending: roundMoney(wallet?.pending || 0),
      onHold: roundMoney(wallet?.onHold || 0),
      totalEarned: roundMoney(wallet?.totalEarned || 0),
      totalWithdrawn: roundMoney(wallet?.totalWithdrawn || 0),
    },
    leaderboard: { position: ahead + 1, of: Math.max(activeCount, ahead + 1) },
    performance: months.map((m) => ({ label: m.label, clicks: clicksM.get(m.key) || 0, registrations: regsM.get(m.key) || 0, schools: schoolsM.get(m.key) || 0, revenue: roundMoney(revenueM.get(m.key) || 0) })),
  };
}

