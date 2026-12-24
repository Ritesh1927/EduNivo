import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit } from "@/lib/subscriptions/core";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { categoryUpdateSchema, sentOnly } from "@/lib/subscriptions/validation";
import { SubCategory } from "@/models/subscriptions/SubCategory";
import { SubFeature } from "@/models/subscriptions/SubFeature";

type Ctx = { params: Promise<{ id: string }> };

// The key is permanent (features reference it); name, colour, description and order can change.
export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Category not found.", 404);
    const raw = await req.json();
    const patch = sentOnly(categoryUpdateSchema.parse(raw), raw);
    await connectDB();
    const category = await SubCategory.findByIdAndUpdate(id, { $set: patch }, { returnDocument: "after" });
    if (!category) return fail("Category not found.", 404);
    await audit(gate.actor, "category.updated", "category", id, `Category ${category.name} updated`, { fields: Object.keys(patch) });
    return ok({ data: category, message: "Category saved." });
  } catch (err) {
    return handleError(err, "Failed to save the category.");
  }
}

// Only an empty category can be deleted, so no feature is ever orphaned.
export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Category not found.", 404);
    await connectDB();
    const category = await SubCategory.findById(id);
    if (!category) return fail("Category not found.", 404);
    const used = await SubFeature.countDocuments({ category: category.key });
    if (used) return fail(`${used} feature${used === 1 ? " is" : "s are"} in this category. Move ${used === 1 ? "it" : "them"} first.`, 409);
    await category.deleteOne();
    await audit(gate.actor, "category.deleted", "category", id, `Category ${category.name} deleted`);
    return ok({ message: "Category deleted." });
  } catch (err) {
    return handleError(err, "Failed to delete the category.");
  }
}
