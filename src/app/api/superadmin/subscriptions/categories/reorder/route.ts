import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit } from "@/lib/subscriptions/core";
import { handleError, ok } from "@/lib/subscriptions/http";
import { applyOrder } from "@/lib/subscriptions/packages";
import { reorderSchema } from "@/lib/subscriptions/validation";
import { SubCategory } from "@/models/subscriptions/SubCategory";

// PUT /api/superadmin/subscriptions/categories/reorder -- { ids } in their new display order.
export async function PUT(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { ids } = reorderSchema.parse(await req.json());
    await connectDB();
    const n = await applyOrder(SubCategory, ids);
    await audit(gate.actor, "category.reordered", "category", "-", `${n} categories reordered`);
    return ok({ message: "Order saved." });
  } catch (err) {
    return handleError(err, "Failed to save the order.");
  }
}
