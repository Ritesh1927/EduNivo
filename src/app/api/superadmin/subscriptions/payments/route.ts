import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { escapeRegex, handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { PAYMENT_METHODS } from "@/lib/subscriptions/options";
import { SubPayment } from "@/models/subscriptions/SubPayment";

// GET ?method=&status=&purpose=&q=&from=&to=&page= -- every transaction with totals.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp, 20);
    const filter: Record<string, unknown> = {};
    const method = sp.get("method");
    if (method && (PAYMENT_METHODS as readonly string[]).includes(method)) filter.method = method;
    const status = sp.get("status");
    if (status === "captured" || status === "refunded") filter.status = status;
    const purpose = sp.get("purpose");
    if (purpose === "addon" || purpose === "subscription" || purpose === "renewal") filter.purpose = purpose;
    const range: Record<string, Date> = {};
    if (sp.get("from")) range.$gte = new Date(`${sp.get("from")}T00:00:00+05:30`);
    if (sp.get("to")) range.$lte = new Date(`${sp.get("to")}T23:59:59.999+05:30`);
    if (Object.keys(range).length) filter.paidAt = range;
    const q = (sp.get("q") || "").trim();
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: "i" };
      filter.$or = [{ txnNo: rx }, { schoolName: rx }, { reference: rx }, { gatewayPaymentId: rx }, { orderNo: rx }, { invoiceNo: rx }];
    }
    const [total, rows, sums] = await Promise.all([
      SubPayment.countDocuments(filter),
      SubPayment.find(filter).sort({ paidAt: -1 }).skip(skip).limit(limit).lean(),
      SubPayment.aggregate<{ _id: string; amount: number; n: number }>([{ $match: filter }, { $group: { _id: "$status", amount: { $sum: "$amount" }, n: { $sum: 1 } } }]),
    ]);
    const by = Object.fromEntries(sums.map((s) => [s._id, s]));
    return ok({
      data: rows,
      pagination: pageMeta(total, page, limit),
      totals: { captured: by.captured?.amount || 0, capturedCount: by.captured?.n || 0, refunded: by.refunded?.amount || 0, refundedCount: by.refunded?.n || 0 },
    });
  } catch (err) {
    return handleError(err, "Failed to load payments.");
  }
}
