import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { fail, handleError, isObjectId, ok, siteOrigin } from "@/lib/subscriptions/http";
import { orderActionSchema } from "@/lib/subscriptions/validation";
import { cancelOrder, fulfillOrder, markOrderPaid, refundOrder } from "@/lib/subscriptions/orders";
import { audit } from "@/lib/subscriptions/core";
import { SubOrder } from "@/models/subscriptions/SubOrder";
import { SubPayment } from "@/models/subscriptions/SubPayment";
import { SubInvoice } from "@/models/subscriptions/SubInvoice";
import { SubLicense } from "@/models/subscriptions/SubLicense";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Order not found.", 404);
    await connectDB();
    const order = await SubOrder.findById(id).lean();
    if (!order) return fail("Order not found.", 404);
    const [payment, invoice, licenses] = await Promise.all([
      SubPayment.findOne({ orderId: order._id }).lean(),
      order.kind === "invoice" ? SubInvoice.findById(order.invoiceId).lean() : SubInvoice.findOne({ orderId: order._id, kind: "addon" }).lean(),
      SubLicense.find({ orderId: order._id }).lean(),
    ]);
    return ok({ data: { ...order, payment, invoice, licenses } });
  } catch (err) {
    return handleError(err, "Failed to load the order.");
  }
}

// PATCH {action: mark_paid | activate | cancel | refund}
export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Order not found.", 404);
    const body = orderActionSchema.parse(await req.json());
    const origin = siteOrigin(req);
    let order;
    let message: string;
    switch (body.action) {
      case "mark_paid":
        order = await markOrderPaid(id, gate.actor, { method: body.method, reference: body.reference }, origin);
        message = "Payment recorded and features activated.";
        break;
      case "activate":
        order = await fulfillOrder(id, { name: gate.actor.name, role: "superadmin" }, origin);
        await audit(gate.actor, "order.activate_retry", "order", id, `${order.orderNo} activated by hand`);
        message = "Order activated.";
        break;
      case "cancel":
        order = await cancelOrder(id, gate.actor, body.reason);
        message = "Order cancelled.";
        break;
      case "refund":
        order = await refundOrder(id, gate.actor, body.reason);
        message = "Order marked refunded and its licenses switched off. Remember to refund the money in Razorpay.";
        break;
    }
    return ok({ data: order, message });
  } catch (err) {
    return handleError(err, "Failed to update the order.");
  }
}
