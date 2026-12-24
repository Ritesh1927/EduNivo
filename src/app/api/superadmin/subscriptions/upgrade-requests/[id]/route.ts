import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit, history, notifySchool } from "@/lib/subscriptions/core";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { upgradeRequestActionSchema } from "@/lib/subscriptions/validation";
import { SubUpgradeRequest } from "@/models/subscriptions/SubUpgradeRequest";

// PATCH /api/superadmin/subscriptions/upgrade-requests/:id -- { status }.
// Marking it done doesn't change the plan; the Super Admin assigns the
// package (and price) from the school page as usual.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Request not found.", 404);
    const { status } = upgradeRequestActionSchema.parse(await req.json());
    await connectDB();
    const request = await SubUpgradeRequest.findById(id);
    if (!request) return fail("Request not found.", 404);
    if (request.status === status) return ok({ data: request, message: "No change." });
    request.status = status;
    request.handledByName = status === "open" ? "" : gate.actor.name;
    request.handledAt = status === "open" ? null : new Date();
    await request.save();
    const label = status === "done" ? "completed" : status === "declined" ? "declined" : "reopened";
    await history(request.schoolId, `upgrade_request_${label}`, `Request for the ${request.toPackageName} plan ${label}`, { name: gate.actor.name, role: "superadmin" });
    if (status === "declined") {
      await notifySchool(request.schoolId, { type: "upgrade_request", title: `Your request for the ${request.toPackageName} plan was declined`, body: "Contact us if you have questions.", link: "/dashboard/subscription/plans" });
    }
    await audit(gate.actor, `upgrade.${label}`, "school", String(request.schoolId), `${request.schoolName}: ${request.toPackageName} request ${label}`);
    return ok({ data: request, message: `Request ${label}.` });
  } catch (err) {
    return handleError(err, "Failed to update the request.");
  }
}
