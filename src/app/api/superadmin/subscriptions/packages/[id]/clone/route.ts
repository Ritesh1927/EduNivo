import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit } from "@/lib/subscriptions/core";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { uniqueSlug } from "@/lib/subscriptions/packages";
import { SubPackage } from "@/models/subscriptions/SubPackage";

// POST /api/superadmin/subscriptions/packages/:id/clone -- a draft copy ("Duplicate" in the UI).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Package not found.", 404);
    await connectDB();
    const src = await SubPackage.findById(id).lean();
    if (!src) return fail("Package not found.", 404);
    const name = `${src.name} (copy)`.slice(0, 40);
    const copy = await SubPackage.create({
      name,
      slug: await uniqueSlug(name),
      tagline: src.tagline,
      description: src.description,
      color: src.color,
      highlights: src.highlights ?? [],
      badge: "",
      icon: src.icon || "Sparkles",
      iconImage: src.iconImage || "",
      ctaLabel: src.ctaLabel || "",
      notes: src.notes || "",
      visibility: src.visibility || "public",
      monthlyPrice: src.monthlyPrice,
      yearlyPrice: src.yearlyPrice,
      featureKeys: src.featureKeys,
      status: "draft",
      isPopular: false,
      sortOrder: (src.sortOrder || 0) + 1,
    });
    await audit(gate.actor, "package.cloned", "package", String(copy._id), `${src.name} cloned as ${copy.name}`);
    return ok({ data: copy, message: "Package cloned as a draft." }, 201);
  } catch (err) {
    return handleError(err, "Failed to clone the package.");
  }
}
