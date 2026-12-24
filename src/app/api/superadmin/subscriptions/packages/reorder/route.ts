import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit } from "@/lib/subscriptions/core";
import { handleError, ok } from "@/lib/subscriptions/http";
import { applyOrder } from "@/lib/subscriptions/packages";
import { reorderSchema } from "@/lib/subscriptions/validation";
import { SubPackage } from "@/models/subscriptions/SubPackage";

// PUT /api/superadmin/subscriptions/packages/reorder -- { ids } in their new display order.
export async function PUT(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { ids } = reorderSchema.parse(await req.json());
    await connectDB();
    const n = await applyOrder(SubPackage, ids);
    await audit(gate.actor, "package.reordered", "package", "-", `${n} packages reordered`);
    return ok({ message: "Order saved." });
  } catch (err) {
    return handleError(err, "Failed to save the order.");
  }
}
