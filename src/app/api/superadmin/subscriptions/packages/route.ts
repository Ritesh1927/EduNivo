import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit, ensureCatalog } from "@/lib/subscriptions/core";
import { handleError, ok } from "@/lib/subscriptions/http";
import { packageSchema } from "@/lib/subscriptions/validation";
import { uniqueSlug, cleanFeatureKeys } from "@/lib/subscriptions/packages";
import { SubPackage } from "@/models/subscriptions/SubPackage";
import { SubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";

// GET  /api/superadmin/subscriptions/packages -- every package with its school count.
// POST /api/superadmin/subscriptions/packages -- create a package.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await ensureCatalog();
    const [packages, counts] = await Promise.all([
      SubPackage.find().sort({ sortOrder: 1, createdAt: 1 }).lean(),
      SubSchoolSubscription.aggregate<{ _id: unknown; n: number }>([{ $match: { status: { $ne: "cancelled" } } }, { $group: { _id: "$packageId", n: { $sum: 1 } } }]),
    ]);
    const byId = new Map(counts.map((c) => [String(c._id), c.n]));
    return ok({ data: packages.map((p) => ({ ...p, schools: byId.get(String(p._id)) || 0 })) });
  } catch (err) {
    return handleError(err, "Failed to load packages.");
  }
}

export async function POST(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const input = packageSchema.parse(await req.json());
    await connectDB();
    const last = await SubPackage.findOne().sort({ sortOrder: -1 }).select("sortOrder").lean();
    const pkg = await SubPackage.create({
      ...input,
      sortOrder: input.sortOrder || (last?.sortOrder ?? 0) + 1,
      featureKeys: await cleanFeatureKeys(input.featureKeys),
      slug: await uniqueSlug(input.name),
      publishedAt: input.status === "published" ? new Date() : null,
    });
    await audit(gate.actor, "package.created", "package", String(pkg._id), `${pkg.name} created (${pkg.status})`);
    return ok({ data: pkg, message: "Package created." }, 201);
  } catch (err) {
    return handleError(err, "Failed to create the package.");
  }
}
