import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { getSubSettings, listCategories, schoolAccess, subscriptionView } from "@/lib/subscriptions/core";
import { SubUpgradeRequest } from "@/models/subscriptions/SubUpgradeRequest";
import { fail, handleError, isObjectId, ok, siteOrigin } from "@/lib/subscriptions/http";
import { assignSchema, subscriptionActionSchema } from "@/lib/subscriptions/validation";
import { assignSubscription, getTenant, renewSubscription, resolveSchoolId, updateSubscription } from "@/lib/subscriptions/schools";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { SubInvoice } from "@/models/subscriptions/SubInvoice";
import { SubPayment } from "@/models/subscriptions/SubPayment";
import { SubOrder } from "@/models/subscriptions/SubOrder";
import { SubHistory } from "@/models/subscriptions/SubHistory";
import { SubSchoolPricing } from "@/models/subscriptions/SubSchoolPricing";
import { SubFeaturePricing } from "@/models/subscriptions/SubFeaturePricing";
import { SubFeature } from "@/models/subscriptions/SubFeature";

type Ctx = { params: Promise<{ schoolId: string }> };

// GET -- everything about one school's subscription: package, price,
// renewal, add-ons, license history, invoices, transactions, total spend.
export async function GET(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const schoolId = await resolveSchoolId((await params).schoolId);
    if (!isObjectId(schoolId)) return fail("School not found.", 404);
    const { admin, school } = await getTenant(schoolId);
    await connectDB();
    const [access, licenses, invoices, payments, orders, timeline, packagePricing, featurePricing, spend, catalog, settings, categories, upgradeRequests] = await Promise.all([
      schoolAccess(schoolId),
      SubLicense.find({ schoolId }).sort({ createdAt: -1 }).limit(100).lean(),
      SubInvoice.find({ schoolId }).sort({ issuedAt: -1 }).limit(50).lean(),
      SubPayment.find({ schoolId }).sort({ paidAt: -1 }).limit(50).lean(),
      SubOrder.find({ schoolId }).sort({ createdAt: -1 }).limit(30).lean(),
      SubHistory.find({ schoolId }).sort({ createdAt: -1 }).limit(60).lean(),
      SubSchoolPricing.find({ schoolId }).populate("packageId", "name").lean(),
      SubFeaturePricing.find({ schoolId }).lean(),
      SubPayment.aggregate<{ _id: null; total: number; count: number }>([{ $match: { schoolId: new Types.ObjectId(schoolId), status: "captured" } }, { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } }]),
      SubFeature.find().select("key name category icon isCore status").sort({ sortOrder: 1, name: 1 }).lean(),
      getSubSettings(),
      listCategories(),
      SubUpgradeRequest.find({ schoolId }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    const due = invoices.filter((i) => i.status === "due");
    return ok({
      data: {
        school: {
          schoolId,
          name: admin.schoolName || "",
          code: admin.schoolCode || school?.code || "",
          adminName: admin.name,
          email: admin.email,
          phone: admin.schoolPhone || admin.phone || "",
          address: admin.schoolAddress || "",
          isActive: admin.isActive !== false,
          joinedAt: (admin as { createdAt?: Date }).createdAt ?? null,
          legacyPlan: school?.license ? { planName: school.license.planName, status: school.license.status } : null,
        },
        subscription: access.subscription ? subscriptionView(access.subscription) : null,
        featureKeys: access.featureKeys,
        addonKeys: access.addonKeys,
        licenses,
        invoices,
        payments,
        orders,
        timeline,
        packagePricing,
        featurePricing,
        catalog,
        categories,
        upgradeRequests,
        enforceFeatureAccess: settings.enforceFeatureAccess,
        totals: { spend: spend[0]?.total || 0, payments: spend[0]?.count || 0, dueAmount: due.reduce((s, i) => s + i.total, 0), dueCount: due.length },
      },
    });
  } catch (err) {
    return handleError(err, "Failed to load the school.");
  }
}

// PUT -- assign or change the package (with the negotiated price).
export async function PUT(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const schoolId = await resolveSchoolId((await params).schoolId);
    if (!isObjectId(schoolId)) return fail("School not found.", 404);
    const input = assignSchema.parse(await req.json());
    const sub = await assignSubscription(schoolId, input, gate.actor, siteOrigin(req));
    return ok({ data: subscriptionView(sub), message: `${sub.packageName} assigned.` });
  } catch (err) {
    return handleError(err, "Failed to assign the package.");
  }
}

// PATCH -- renew / change status / payment status / extra features / details.
export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const schoolId = await resolveSchoolId((await params).schoolId);
    if (!isObjectId(schoolId)) return fail("School not found.", 404);
    const body = subscriptionActionSchema.parse(await req.json());
    let sub;
    let message = "Subscription updated.";
    switch (body.action) {
      case "renew":
        sub = await renewSubscription(schoolId, body, gate.actor, siteOrigin(req));
        message = `Renewed until ${sub.renewalDate.toLocaleDateString("en-IN")}.`;
        break;
      case "status":
        sub = await updateSubscription(schoolId, { status: body.status, note: body.note }, gate.actor);
        break;
      case "payment_status":
        sub = await updateSubscription(schoolId, { paymentStatus: body.paymentStatus }, gate.actor);
        break;
      case "features":
        sub = await updateSubscription(schoolId, { extraFeatureKeys: body.extraFeatureKeys }, gate.actor);
        message = "Features updated.";
        break;
      case "details":
        sub = await updateSubscription(schoolId, { renewalDate: body.renewalDate, autoRenew: body.autoRenew, notes: body.notes }, gate.actor);
        break;
    }
    return ok({ data: subscriptionView(sub), message });
  } catch (err) {
    return handleError(err, "Failed to update the subscription.");
  }
}
