import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { handleError, ok } from "@/lib/subscriptions/http";
import { requestUpgrade } from "@/lib/subscriptions/plans";
import { upgradeRequestSchema } from "@/lib/subscriptions/validation";

// POST /api/subscription/upgrade-request -- ask the EduNivo team to move the
// school to another plan. The Super Admin makes the change (and agrees the
// price); nothing about the current plan changes here.
export async function POST(req: Request) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const input = upgradeRequestSchema.parse(await req.json());
    const request = await requestUpgrade(gate.actor, input);
    return ok({ data: request, message: "Request sent. Our team will contact you shortly." }, 201);
  } catch (err) {
    return handleError(err, "Failed to send the request.");
  }
}
