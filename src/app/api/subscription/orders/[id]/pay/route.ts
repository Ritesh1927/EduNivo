import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { resumeOrderPayment } from "@/lib/subscriptions/orders";

// POST -- resume online payment for one of this school's unpaid orders.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Order not found.", 404);
    const { order, checkout } = await resumeOrderPayment(gate.actor, id);
    return ok({ data: { order: { _id: order._id, orderNo: order.orderNo, total: order.total }, checkout } });
  } catch (err) {
    return handleError(err, "Failed to start the payment.");
  }
}
