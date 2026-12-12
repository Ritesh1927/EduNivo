import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { approveCodeRequest, rejectCodeRequest } from "@/lib/partners/codeRequests";
import { fail, handleError, isObjectId, ok, siteOrigin } from "@/lib/partners/http";
import { codeRequestDecisionSchema } from "@/lib/partners/validation";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/superadmin/partners/code-requests/:id
//   { action: "approve", approval: { code, ...terms } } -- creates the promo code for the partner
//   { action: "reject", note }                          -- reason is shown to the partner
export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Request not found.", 404);
    const body = codeRequestDecisionSchema.parse(await req.json().catch(() => null));
    const origin = siteOrigin(req);
    if (body.action === "approve") {
      const result = await approveCodeRequest(id, body.approval, gate.admin, origin);
      return ok({ message: `${result.code} created and sent to the partner.`, data: result });
    }
    await rejectCodeRequest(id, body.note, gate.admin, origin);
    return ok({ message: "Request rejected. The partner has been told why." });
  } catch (err) {
    return handleError(err, "Failed to update the request.");
  }
}
