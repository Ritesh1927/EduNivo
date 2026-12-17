import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { escapeRegex, handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { SubInvoice } from "@/models/subscriptions/SubInvoice";

// GET ?status=&kind=&q=&page= -- all invoices with totals by status.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp, 20);
    const filter: Record<string, unknown> = {};
    const status = sp.get("status");
    if (status === "overdue") Object.assign(filter, { status: "due", dueDate: { $lt: new Date() } });
    else if (status === "paid" || status === "due" || status === "void") filter.status = status;
    const kind = sp.get("kind");
    if (kind === "subscription" || kind === "renewal" || kind === "addon") filter.kind = kind;
    const q = (sp.get("q") || "").trim();
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: "i" };
      filter.$or = [{ invoiceNo: rx }, { "billTo.name": rx }, { "billTo.email": rx }];
    }
    const [total, rows, sums] = await Promise.all([
      SubInvoice.countDocuments(filter),
      SubInvoice.find(filter).sort({ issuedAt: -1 }).skip(skip).limit(limit).lean(),
      SubInvoice.aggregate<{ _id: string; amount: number; n: number }>([{ $group: { _id: "$status", amount: { $sum: "$total" }, n: { $sum: 1 } } }]),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit), totals: Object.fromEntries(sums.map((s) => [s._id, { amount: s.amount, count: s.n }])) });
  } catch (err) {
    return handleError(err, "Failed to load invoices.");
  }
}
