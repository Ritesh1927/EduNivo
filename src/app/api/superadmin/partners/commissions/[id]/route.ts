import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { clearPartnerCache } from "@/lib/partners/cache";
import { fail, handleError, isObjectId, ok } from "@/lib/partners/http";
import { approveCommission, rejectCommission } from "@/lib/partners/wallet";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/superadmin/partners/commissions/:id  { action: "approve" } | { action: "reject", reason }
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(3, "Give a reason for the partner.").max(500) }),
]);

export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Commission not found.", 404);
    const body = actionSchema.parse(await req.json().catch(() => null));
    await connectDB();
    if (body.action === "approve") await approveCommission(id, gate.admin.name);
    else await rejectCommission(id, gate.admin.name, body.reason);
    clearPartnerCache();
    return ok({ message: body.action === "approve" ? "Commission approved and credited." : "Commission rejected." });
  } catch (err) {
    return handleError(err, "Failed to update the commission.");
  }
}
