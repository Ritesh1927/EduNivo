import { connectDB } from "@/lib/db";
import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { getSubSettings } from "@/lib/subscriptions/core";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { SubInvoice } from "@/models/subscriptions/SubInvoice";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Invoice not found.", 404);
    await connectDB();
    const invoice = await SubInvoice.findOne({ _id: id, schoolId: gate.actor.schoolId }).select("-createdByName").lean();
    if (!invoice) return fail("Invoice not found.", 404);
    return ok({ data: { ...invoice, taxLabel: (await getSubSettings()).taxLabel } });
  } catch (err) {
    return handleError(err, "Failed to load the invoice.");
  }
}
