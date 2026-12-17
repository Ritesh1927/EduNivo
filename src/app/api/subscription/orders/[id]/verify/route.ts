import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { fail, handleError, isObjectId, ok, siteOrigin } from "@/lib/subscriptions/http";
import { verifySchema } from "@/lib/subscriptions/validation";
import { verifyCheckout } from "@/lib/subscriptions/orders";

// POST -- Razorpay Checkout's success callback. HMAC-verifies the payment
// against the order this server created, then activates it.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Order not found.", 404);
    const body = verifySchema.parse(await req.json());
    const order = await verifyCheckout(gate.actor, id, body, siteOrigin(req));
    return ok({ data: { _id: order._id, orderNo: order.orderNo, status: order.status }, message: order.status === "activated" ? "Payment successful. Your features are live." : "Payment received." });
  } catch (err) {
    return handleError(err, "Payment verification failed.");
  }
}
