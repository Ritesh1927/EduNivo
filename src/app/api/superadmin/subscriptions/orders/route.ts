import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { escapeRegex, handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { ORDER_STATUSES } from "@/lib/subscriptions/options";
import { SubOrder } from "@/models/subscriptions/SubOrder";

// GET ?status=&q=&page= -- add-on orders, newest first, with per-status counts.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp, 20);
    const status = sp.get("status") || "all";
    const q = (sp.get("q") || "").trim();
    const filter: Record<string, unknown> = {};
    if (status === "open") filter.status = { $in: ["pending", "payment_pending", "paid", "verified"] };
    else if ((ORDER_STATUSES as readonly string[]).includes(status)) filter.status = status;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: "i" };
      filter.$or = [{ orderNo: rx }, { schoolName: rx }, { "items.name": rx }, { razorpayPaymentId: rx }];
    }
    const [total, rows, counts] = await Promise.all([
      SubOrder.countDocuments(filter),
      SubOrder.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      SubOrder.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
  } catch (err) {
    return handleError(err, "Failed to load orders.");
  }
}
