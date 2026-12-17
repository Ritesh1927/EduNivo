import { connectDB } from "@/lib/db";
import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { SubInvoice } from "@/models/subscriptions/SubInvoice";

export async function GET(req: Request) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const { page, limit, skip } = pageParams(new URL(req.url).searchParams, 10);
    const filter = { schoolId: gate.actor.schoolId };
    const [total, rows] = await Promise.all([
      SubInvoice.countDocuments(filter),
      SubInvoice.find(filter).sort({ issuedAt: -1 }).skip(skip).limit(limit).select("invoiceNo kind total status issuedAt dueDate paidAt lines.description").lean(),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load invoices.");
  }
}
