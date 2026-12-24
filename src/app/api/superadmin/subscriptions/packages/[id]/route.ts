import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit } from "@/lib/subscriptions/core";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { packageUpdateSchema, sentOnly } from "@/lib/subscriptions/validation";
import { cleanFeatureKeys, uniqueSlug } from "@/lib/subscriptions/packages";
import { SubPackage } from "@/models/subscriptions/SubPackage";
import { SubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";
import { SubSchoolPricing } from "@/models/subscriptions/SubSchoolPricing";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  const { id } = await params;
  if (!isObjectId(id)) return fail("Package not found.", 404);
  await connectDB();
  const pkg = await SubPackage.findById(id).lean();
  if (!pkg) return fail("Package not found.", 404);
  const schools = await SubSchoolSubscription.countDocuments({ packageId: pkg._id, status: { $ne: "cancelled" } });
  return ok({ data: { ...pkg, schools } });
}

// Edits the template only. Schools already on this package keep the
// feature snapshot they were assigned until they're re-assigned or renewed.
export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Package not found.", 404);
    const raw = await req.json();
    const patch = sentOnly(packageUpdateSchema.parse(raw), raw);
    await connectDB();
    const pkg = await SubPackage.findById(id);
    if (!pkg) return fail("Package not found.", 404);
    const wasStatus = pkg.status;
    if (patch.featureKeys) patch.featureKeys = await cleanFeatureKeys(patch.featureKeys);
    if (patch.name && patch.name !== pkg.name) pkg.slug = await uniqueSlug(patch.name, id);
    Object.assign(pkg, patch);
    if (patch.status === "published" && wasStatus !== "published") pkg.publishedAt = new Date();
    if (pkg.status === "published" && pkg.featureKeys.length === 0) return fail("Add at least one feature before publishing.", 400);
    await pkg.save();
    const what = patch.status && patch.status !== wasStatus ? `${pkg.name} ${patch.status}` : `${pkg.name} updated`;
    await audit(gate.actor, patch.status && patch.status !== wasStatus ? `package.${patch.status}` : "package.updated", "package", id, what, { fields: Object.keys(patch) });
    return ok({ data: pkg, message: patch.status === "published" && wasStatus !== "published" ? "Package published." : "Package saved." });
  } catch (err) {
    return handleError(err, "Failed to save the package.");
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Package not found.", 404);
    await connectDB();
    const pkg = await SubPackage.findById(id);
    if (!pkg) return fail("Package not found.", 404);
    const inUse = await SubSchoolSubscription.countDocuments({ packageId: pkg._id });
    if (inUse) return fail(`${inUse} school${inUse === 1 ? " is" : "s are"} on this package. Disable it instead.`, 409);
    await Promise.all([pkg.deleteOne(), SubSchoolPricing.deleteMany({ packageId: pkg._id })]);
    await audit(gate.actor, "package.deleted", "package", id, `${pkg.name} deleted`);
    return ok({ message: "Package deleted." });
  } catch (err) {
    return handleError(err, "Failed to delete the package.");
  }
}
