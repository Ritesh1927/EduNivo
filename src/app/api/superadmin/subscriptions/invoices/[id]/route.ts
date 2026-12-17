import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { invoiceActionSchema } from "@/lib/subscriptions/validation";
import { markInvoicePaid, voidInvoice } from "@/lib/subscriptions/schools";
import { getSubSettings } from "@/lib/subscriptions/core";
import { SubInvoice } from "@/models/subscriptions/SubInvoice";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Invoice not found.", 404);
    await connectDB();
    const invoice = await SubInvoice.findById(id).lean();
    if (!invoice) return fail("Invoice not found.", 404);
    const settings = await getSubSettings();
    return ok({ data: { ...invoice, taxLabel: settings.taxLabel } });
  } catch (err) {
    return handleError(err, "Failed to load the invoice.");
  }
}

// PATCH {action: mark_paid (method, reference) | void (reason)}
export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Invoice not found.", 404);
    const body = invoiceActionSchema.parse(await req.json());
    const invoice = body.action === "mark_paid" ? await markInvoicePaid(id, { method: body.method, reference: body.reference }, gate.actor) : await voidInvoice(id, body.reason, gate.actor);
    return ok({ data: invoice, message: body.action === "mark_paid" ? "Invoice marked paid." : "Invoice voided." });
  } catch (err) {
    return handleError(err, "Failed to update the invoice.");
  }
}
