import { requirePartner } from "@/lib/partners/auth";
import { cancelCodeRequest } from "@/lib/partners/codeRequests";
import { fail, handleError, isObjectId, ok } from "@/lib/partners/http";

type Ctx = { params: Promise<{ id: string }> };

// DELETE /api/partners/me/code-requests/:id -- cancel an own request that is still pending
export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Request not found.", 404);
    const done = await cancelCodeRequest(gate.influencer._id, id);
    return ok({ message: `Request ${done.requestNo} cancelled.` });
  } catch (err) {
    return handleError(err, "Couldn't cancel the request.");
  }
}
