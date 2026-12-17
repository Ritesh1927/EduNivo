import { connectDB } from "@/lib/db";
import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { checkoutSchema } from "@/lib/subscriptions/validation";
import { createAddonOrder } from "@/lib/subscriptions/orders";
import { SubOrder } from "@/models/subscriptions/SubOrder";

// GET  -- this school's orders.
// POST {items: [{featureKey, cycle}]} -- check out the cart. Prices and tax
// are computed on the server; anything the browser sends besides the
// feature keys and billing cycles is ignored.
export async function GET(req: Request) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const { page, limit, skip } = pageParams(new URL(req.url).searchParams, 10);
    const filter = { schoolId: gate.actor.schoolId };
    const [total, rows] = await Promise.all([
      SubOrder.countDocuments(filter),
      SubOrder.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select("-timeline.by").lean(),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load your orders.");
  }
}

export async function POST(req: Request) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { items } = checkoutSchema.parse(await req.json());
    const { order, checkout } = await createAddonOrder(gate.actor, items);
    return ok(
      {
        data: { order: { _id: order._id, orderNo: order.orderNo, total: order.total, subtotal: order.subtotal, taxAmount: order.taxAmount, status: order.status }, checkout },
        message: checkout ? "Order created." : "Order placed. Our team will share payment details and activate it once paid.",
      },
      201,
    );
  } catch (err) {
    return handleError(err, "Failed to place the order.");
  }
}
