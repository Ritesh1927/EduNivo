import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit, listCategories } from "@/lib/subscriptions/core";
import { fail, handleError, ok } from "@/lib/subscriptions/http";
import { categorySchema } from "@/lib/subscriptions/validation";
import { SubCategory } from "@/models/subscriptions/SubCategory";
import { SubFeature } from "@/models/subscriptions/SubFeature";

// GET  /api/superadmin/subscriptions/categories -- categories with feature counts.
// POST /api/superadmin/subscriptions/categories -- add a category.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const [categories, counts] = await Promise.all([
      listCategories(),
      SubFeature.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$category", n: { $sum: 1 } } }]),
    ]);
    const byKey = new Map(counts.map((c) => [c._id, c.n]));
    return ok({ data: categories.map((c) => ({ ...c, features: byKey.get(c.key) || 0 })) });
  } catch (err) {
    return handleError(err, "Failed to load categories.");
  }
}

export async function POST(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const input = categorySchema.parse(await req.json());
    await connectDB();
    if (await SubCategory.exists({ key: input.key })) return fail("A category with this key already exists.", 409);
    const last = await SubCategory.findOne().sort({ sortOrder: -1 }).select("sortOrder").lean();
    const category = await SubCategory.create({ ...input, sortOrder: input.sortOrder || (last?.sortOrder ?? 0) + 1 });
    await audit(gate.actor, "category.created", "category", String(category._id), `Category ${category.name} added`);
    return ok({ data: category, message: "Category added." }, 201);
  } catch (err) {
    return handleError(err, "Failed to add the category.");
  }
}
