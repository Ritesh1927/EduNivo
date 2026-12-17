import { connectDB } from "@/lib/db";
import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { SubPayment } from "@/models/subscriptions/SubPayment";

export async function GET(req: Request) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const { page, limit, skip } = pageParams(new URL(req.url).searchParams, 10);
    const filter = { schoolId: gate.actor.schoolId };
    const [total, rows] = await Promise.all([
      SubPayment.countDocuments(filter),
      SubPayment.find(filter).sort({ paidAt: -1 }).skip(skip).limit(limit).select("txnNo purpose amount method reference gatewayPaymentId status paidAt orderNo invoiceNo invoiceId").lean(),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load transactions.");
  }
}
