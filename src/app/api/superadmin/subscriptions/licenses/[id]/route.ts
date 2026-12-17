import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { licenseActionSchema } from "@/lib/subscriptions/validation";
import { licenseAction } from "@/lib/subscriptions/schools";

// PATCH {action: revoke (reason) | extend (endDate) | reactivate}
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("License not found.", 404);
    const body = licenseActionSchema.parse(await req.json());
    const lic = await licenseAction(id, body, gate.actor);
    return ok({ data: lic, message: body.action === "revoke" ? "License revoked." : body.action === "extend" ? "License extended." : "License reactivated." });
  } catch (err) {
    return handleError(err, "Failed to update the license.");
  }
}
