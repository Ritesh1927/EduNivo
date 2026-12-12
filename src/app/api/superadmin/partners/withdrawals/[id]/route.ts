import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { clearPartnerCache } from "@/lib/partners/cache";
import { fail, handleError, isObjectId, ok } from "@/lib/partners/http";
import { approveWithdrawal, markWithdrawalPaid, rejectWithdrawal } from "@/lib/partners/wallet";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/superadmin/partners/withdrawals/:id
//   { action: "approve", note? } | { action: "reject", note } | { action: "mark_paid", transactionRef, note? }
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), note: z.string().trim().max(500).optional().default("") }),
  z.object({ action: z.literal("reject"), note: z.string().trim().min(3, "Tell the partner why.").max(500) }),
  z.object({ action: z.literal("mark_paid"), transactionRef: z.string().trim().min(3, "Enter the UTR / transaction reference.").max(80), note: z.string().trim().max(500).optional().default("") }),
]);

export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Request not found.", 404);
    const body = actionSchema.parse(await req.json().catch(() => null));
    await connectDB();
    if (body.action === "approve") await approveWithdrawal(id, gate.admin.name, body.note);
    else if (body.action === "reject") await rejectWithdrawal(id, gate.admin.name, body.note);
    else await markWithdrawalPaid(id, gate.admin.name, body.transactionRef, body.note);
    clearPartnerCache();
    const message = { approve: "Withdrawal approved.", reject: "Withdrawal rejected and amount returned.", mark_paid: "Marked as paid." }[body.action];
    return ok({ message });
  } catch (err) {
    return handleError(err, "Failed to update the withdrawal.");
  }
}
