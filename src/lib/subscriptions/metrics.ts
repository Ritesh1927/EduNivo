import { SubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { SubPayment } from "@/models/subscriptions/SubPayment";
import { roundMoney } from "./options";

// Revenue maths shared by the dashboard and analytics.

/** Monthly recurring revenue: running subscriptions + running add-ons, as a monthly amount (ex-tax). */
export async function recurringRevenue() {
  const now = new Date();
  const [subs, addons] = await Promise.all([
    SubSchoolSubscription.find({ status: { $in: ["active", "trial"] }, renewalDate: { $gte: now } }).select("negotiatedPrice months status packageName").lean(),
    SubLicense.find({ status: "active", source: "addon", billingCycle: { $in: ["monthly", "yearly"] }, $or: [{ endDate: null }, { endDate: { $gte: now } }] }).select("price billingCycle").lean(),
  ]);
  const subMrr = subs.filter((s) => s.status === "active").reduce((sum, s) => sum + s.negotiatedPrice / Math.max(1, s.months || 1), 0);
  const addonMrr = addons.reduce((sum, l) => sum + (l.billingCycle === "yearly" ? l.price / 12 : l.price), 0);
  return { mrr: roundMoney(subMrr + addonMrr), subMrr: roundMoney(subMrr), addonMrr: roundMoney(addonMrr), running: subs.length };
}

/** Collected revenue per calendar month (IST) for the last `months` months, split by purpose. */
export async function revenueByMonth(months: number) {
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  start.setMonth(start.getMonth() - (months - 1));
  const rows = await SubPayment.aggregate<{ _id: { ym: string; purpose: string }; amount: number }>([
    { $match: { status: "captured", paidAt: { $gte: start } } },
    { $group: { _id: { ym: { $dateToString: { format: "%Y-%m", date: "$paidAt", timezone: "Asia/Kolkata" } }, purpose: "$purpose" }, amount: { $sum: "$amount" } } },
  ]);
  const out: { month: string; label: string; subscriptions: number; addons: number; total: number }[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(start);
    d.setMonth(start.getMonth() + i);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const subs = rows.filter((r) => r._id.ym === ym && r._id.purpose !== "addon").reduce((s, r) => s + r.amount, 0);
    const addons = rows.filter((r) => r._id.ym === ym && r._id.purpose === "addon").reduce((s, r) => s + r.amount, 0);
    out.push({ month: ym, label: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }), subscriptions: roundMoney(subs), addons: roundMoney(addons), total: roundMoney(subs + addons) });
  }
  return out;
}
