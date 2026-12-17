import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { cancelOrder } from "@/lib/subscriptions/orders";

// POST -- the school cancels one of its own unpaid orders.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Order not found.", 404);
    await cancelOrder(id, gate.actor, "Cancelled by the school", { schoolId: gate.actor.schoolId });
    return ok({ message: "Order cancelled." });
  } catch (err) {
    return handleError(err, "Failed to cancel the order.");
  }
}
