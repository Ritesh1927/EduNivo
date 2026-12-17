import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit, ensureCatalog } from "@/lib/subscriptions/core";
import { handleError, ok, fail } from "@/lib/subscriptions/http";
import { featureSchema } from "@/lib/subscriptions/validation";
import { SubFeature } from "@/models/subscriptions/SubFeature";
import { SubPackage } from "@/models/subscriptions/SubPackage";
import { SubLicense } from "@/models/subscriptions/SubLicense";

// GET  /api/superadmin/subscriptions/features -- the whole catalog with usage counts.
// POST /api/superadmin/subscriptions/features -- add a feature.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await ensureCatalog();
    const [features, packages, licenses] = await Promise.all([
      SubFeature.find().sort({ category: 1, sortOrder: 1, name: 1 }).lean(),
      SubPackage.find({ status: { $ne: "archived" } }).select("name featureKeys").lean(),
      SubLicense.aggregate<{ _id: string; n: number }>([{ $match: { status: "active" } }, { $group: { _id: "$featureKey", n: { $sum: 1 } } }]),
    ]);
    const lic = new Map(licenses.map((l) => [l._id, l.n]));
    const data = features.map((f) => ({
      ...f,
      packages: packages.filter((p) => p.featureKeys.includes(f.key)).map((p) => p.name),
      activeLicenses: lic.get(f.key) || 0,
    }));
    return ok({ data });
  } catch (err) {
    return handleError(err, "Failed to load the feature catalog.");
  }
}

export async function POST(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const input = featureSchema.parse(await req.json());
    await connectDB();
    if (await SubFeature.exists({ key: input.key })) return fail("A feature with this key already exists.", 409);
    const known = await SubFeature.find({ key: { $in: input.dependencies } }).select("key").lean();
    input.dependencies = known.map((k) => k.key).filter((k) => k !== input.key);
    const feature = await SubFeature.create(input);
    await audit(gate.actor, "feature.created", "feature", String(feature._id), `${feature.name} (${feature.key}) added to the catalog`);
    return ok({ data: feature, message: "Feature added." }, 201);
  } catch (err) {
    return handleError(err, "Failed to add the feature.");
  }
}
