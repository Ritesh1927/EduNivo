import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit } from "@/lib/subscriptions/core";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { featureUpdateSchema } from "@/lib/subscriptions/validation";
import { SubFeature } from "@/models/subscriptions/SubFeature";
import { SubPackage } from "@/models/subscriptions/SubPackage";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { SubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Feature not found.", 404);
    const patch = featureUpdateSchema.parse(await req.json());
    await connectDB();
    const feature = await SubFeature.findById(id);
    if (!feature) return fail("Feature not found.", 404);
    if (patch.dependencies) {
      const known = await SubFeature.find({ key: { $in: patch.dependencies } }).select("key dependencies").lean();
      // No circular dependencies: a dependency may not itself depend on this feature.
      const circular = known.find((k) => (k.dependencies || []).includes(feature.key));
      if (circular) return fail(`${circular.key} already depends on ${feature.key}.`, 400);
      patch.dependencies = known.map((k) => k.key).filter((k) => k !== feature.key);
    }
    Object.assign(feature, patch);
    await feature.save();
    await audit(gate.actor, "feature.updated", "feature", id, `${feature.name} updated`, { fields: Object.keys(patch) });
    return ok({ data: feature, message: "Feature saved." });
  } catch (err) {
    return handleError(err, "Failed to save the feature.");
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Feature not found.", 404);
    await connectDB();
    const feature = await SubFeature.findById(id);
    if (!feature) return fail("Feature not found.", 404);
    const [inPackages, licenses, subs, dependents] = await Promise.all([
      SubPackage.countDocuments({ featureKeys: feature.key }),
      SubLicense.countDocuments({ featureKey: feature.key }),
      SubSchoolSubscription.countDocuments({ $or: [{ featureKeys: feature.key }, { extraFeatureKeys: feature.key }] }),
      SubFeature.countDocuments({ dependencies: feature.key }),
    ]);
    if (inPackages || licenses || subs || dependents) {
      return fail("This feature is used by packages, schools, licenses or other features. Set it to Inactive instead.", 409);
    }
    await feature.deleteOne();
    await audit(gate.actor, "feature.deleted", "feature", id, `${feature.name} (${feature.key}) deleted`);
    return ok({ message: "Feature deleted." });
  } catch (err) {
    return handleError(err, "Failed to delete the feature.");
  }
}
