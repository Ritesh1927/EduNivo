import { connectDB } from "@/lib/db";
import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { ensureCatalog, featurePricesFor, getSubSettings, listCategories, schoolAccess, subscriptionView } from "@/lib/subscriptions/core";
import { SubUpgradeRequest } from "@/models/subscriptions/SubUpgradeRequest";
import { handleError, ok } from "@/lib/subscriptions/http";
import { razorpayEnabled } from "@/lib/subscriptions/orders";
import { SubFeature } from "@/models/subscriptions/SubFeature";
import { SubPackage } from "@/models/subscriptions/SubPackage";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { SubInvoice } from "@/models/subscriptions/SubInvoice";
import { SubNotification } from "@/models/subscriptions/SubNotification";
import { SubOrder } from "@/models/subscriptions/SubOrder";

// GET /api/subscription/overview -- the school admin's My Subscription page
// and Add-on Store: plan, renewal, every catalog feature with its state for
// this school (included / add-on / locked) and this school's prices.
export async function GET(req: Request) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await ensureCatalog();
    await connectDB();
    const { schoolId } = gate.actor;
    const [settings, access, features, licenses, dueInvoices, notifications, unread, openOrders, categories, openRequest] = await Promise.all([
      getSubSettings(),
      schoolAccess(schoolId),
      SubFeature.find({ $or: [{ visibility: "public" }, { isCore: true }] }).sort({ sortOrder: 1, name: 1 }).lean(),
      SubLicense.find({ schoolId }).sort({ createdAt: -1 }).limit(50).lean(),
      SubInvoice.find({ schoolId, status: "due" }).sort({ dueDate: 1 }).select("invoiceNo total dueDate kind issuedAt").lean(),
      SubNotification.find({ audience: "school", schoolId }).sort({ createdAt: -1 }).limit(8).lean(),
      SubNotification.countDocuments({ audience: "school", schoolId, read: false }),
      SubOrder.find({ schoolId, status: { $in: ["pending", "payment_pending"] } }).sort({ createdAt: -1 }).limit(5).select("orderNo total items status createdAt razorpayOrderId").lean(),
      listCategories(),
      SubUpgradeRequest.findOne({ schoolId, status: "open" }).sort({ createdAt: -1 }).select("toPackageName billingCycle createdAt").lean(),
    ]);
    const sub = access.subscription;
    const pkg = sub ? await SubPackage.findById(sub.packageId).select("name tagline color description highlights badge icon iconImage").lean() : null;
    // Private features this school was given still show up (as included).
    const extra = await SubFeature.find({ key: { $in: access.featureKeys }, visibility: "private" }).lean();
    const all = [...features, ...extra.filter((e) => !features.some((f) => f.key === e.key))];
    const prices = await featurePricesFor(schoolId, all);
    const included = new Set([...(sub?.featureKeys || []), ...(sub?.extraFeatureKeys || [])]);
    const now = Date.now();
    const data = all.map((f) => {
      const lic = licenses.find((l) => l.featureKey === f.key && l.status === "active" && (!l.endDate || new Date(l.endDate).getTime() >= now));
      const state = included.has(f.key) || f.isCore ? "included" : lic ? "addon" : f.status === "coming_soon" ? "coming_soon" : f.status === "inactive" ? "unavailable" : "locked";
      const p = prices.get(f.key)!;
      return {
        key: f.key,
        name: f.name,
        description: f.description,
        highlights: f.highlights,
        category: f.category,
        icon: f.icon,
        dependencies: f.dependencies,
        state,
        renewable: state === "addon" && !!lic?.endDate && new Date(lic.endDate).getTime() - now <= settings.renewalWindowDays * 86_400_000,
        license: lic ? { licenseNo: lic.licenseNo, endDate: lic.endDate, billingCycle: lic.billingCycle } : null,
        price: { monthly: p.monthlyPrice, yearly: p.yearlyPrice, lifetime: p.defaultPrice, custom: p.custom, list: p.list },
      };
    });
    return ok({
      data: {
        school: { name: gate.actor.schoolName },
        subscription: sub ? subscriptionView(sub) : null,
        package: pkg,
        features: data,
        categories,
        openRequest,
        licenses,
        dueInvoices,
        openOrders,
        notifications,
        unread,
        store: { enabled: settings.allowAddonPurchase, online: razorpayEnabled(), taxPercent: settings.taxPercent, taxLabel: settings.taxLabel, renewalWindowDays: settings.renewalWindowDays },
      },
    });
  } catch (err) {
    return handleError(err, "Failed to load your subscription.");
  }
}
