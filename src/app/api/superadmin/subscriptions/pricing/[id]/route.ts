import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit, history } from "@/lib/subscriptions/core";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { SubSchoolPricing } from "@/models/subscriptions/SubSchoolPricing";
import { SubFeaturePricing } from "@/models/subscriptions/SubFeaturePricing";

// DELETE ?type=package|feature -- remove a negotiated price (the school goes back to list price).
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Price not found.", 404);
    const type = new URL(req.url).searchParams.get("type") === "feature" ? "feature" : "package";
    await connectDB();
    const doc = type === "feature" ? await SubFeaturePricing.findByIdAndDelete(id) : await SubSchoolPricing.findByIdAndDelete(id);
    if (!doc) return fail("Price not found.", 404);
    await history(doc.schoolId, "pricing_removed", `Negotiated ${type} price removed`, { name: gate.actor.name, role: "superadmin" });
    await audit(gate.actor, "pricing.removed", `${type}_pricing`, id, `Negotiated ${type} price removed`);
    return ok({ message: "Negotiated price removed. The school is back on the list price." });
  } catch (err) {
    return handleError(err, "Failed to remove the price.");
  }
}
