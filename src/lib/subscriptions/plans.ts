import { connectDB } from "@/lib/db";
import { SubFeature } from "@/models/subscriptions/SubFeature";
import { SubPackage, type ISubPackage } from "@/models/subscriptions/SubPackage";
import { SubUpgradeRequest } from "@/models/subscriptions/SubUpgradeRequest";
import { SubError } from "./http";
import type { SchoolActor } from "./auth";
import { audit, listCategories, notifySubAdmins, schoolAccess } from "./core";
import { quoteFor } from "./schools";

// The school-facing plan comparison and "Request upgrade". Packages are told
// apart only by their features -- there is no student or user limit.

const PUBLIC_FIELDS = "name slug tagline description highlights badge icon iconImage color ctaLabel isPopular featureKeys monthlyPrice yearlyPrice sortOrder";

export async function comparePlans(actor: SchoolActor) {
  await connectDB();
  const access = await schoolAccess(actor.schoolId);
  const currentId = access.subscription?.packageId ? String(access.subscription.packageId) : null;
  const [packages, features, categories, openRequest] = await Promise.all([
    SubPackage.find({ $or: [{ status: "published", visibility: { $ne: "private" } }, ...(currentId ? [{ _id: currentId }] : [])] })
      .select(PUBLIC_FIELDS)
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean(),
    SubFeature.find({ status: { $ne: "inactive" }, $or: [{ visibility: "public" }, { isCore: true }] })
      .select("key name description category icon status isCore sortOrder")
      .sort({ sortOrder: 1, name: 1 })
      .lean(),
    listCategories(),
    SubUpgradeRequest.findOne({ schoolId: actor.schoolId, status: "open" }).sort({ createdAt: -1 }).lean(),
  ]);
  // This school's own (negotiated) price where one is set.
  const priced = await Promise.all(
    packages.map(async (p) => {
      const [m, y] = await Promise.all([quoteFor(actor.schoolId, p, 1), quoteFor(actor.schoolId, p, 12)]);
      return { ...p, price: { monthly: m.negotiated, yearly: y.negotiated, listMonthly: m.list, listYearly: y.list, custom: !!(m.customPricing || y.customPricing) } };
    }),
  );
  return { packages: priced, features, categories, currentPackageId: currentId, ownedKeys: access.featureKeys, openRequest };
}

export async function requestUpgrade(actor: SchoolActor, input: { packageId: string; billingCycle: "monthly" | "yearly"; message: string }) {
  await connectDB();
  const pkg = await SubPackage.findOne({ _id: input.packageId, status: "published" }).select("name visibility").lean<Pick<ISubPackage, "_id" | "name" | "visibility">>();
  if (!pkg || pkg.visibility === "private") throw new SubError("That plan isn't available.", 404);
  const access = await schoolAccess(actor.schoolId);
  const sub = access.subscription;
  if (sub?.packageId && String(sub.packageId) === String(pkg._id)) throw new SubError(`You're already on the ${pkg.name} plan.`, 409);
  if (await SubUpgradeRequest.exists({ schoolId: actor.schoolId, status: "open" })) {
    throw new SubError("You already have a plan change request open. Our team will be in touch.", 409);
  }
  const request = await SubUpgradeRequest.create({
    schoolId: actor.schoolId,
    schoolName: actor.schoolName,
    fromPackageId: sub?.packageId ?? null,
    fromPackageName: sub?.packageName ?? "",
    toPackageId: pkg._id,
    toPackageName: pkg.name,
    billingCycle: input.billingCycle,
    message: input.message,
    requestedByName: actor.name,
  });
  const from = sub?.packageName ? ` from ${sub.packageName}` : "";
  await notifySubAdmins({
    type: "upgrade_request",
    title: `${actor.schoolName || "A school"} wants the ${pkg.name} plan`,
    body: `Plan change requested${from} (${input.billingCycle}).${input.message ? ` "${input.message}"` : ""}`,
    link: `/super-admin/subscriptions/schools/${actor.schoolId}`,
    schoolId: actor.schoolId,
  });
  await audit(actor, "upgrade.requested", "school", actor.schoolId, `${actor.schoolName}: requested ${pkg.name}${from}`);
  return request;
}
