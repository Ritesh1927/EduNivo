import { requireSchoolAdmin } from "@/lib/subscriptions/auth";
import { ensureCatalog } from "@/lib/subscriptions/core";
import { handleError, ok } from "@/lib/subscriptions/http";
import { comparePlans } from "@/lib/subscriptions/plans";

// GET /api/subscription/plans -- every available plan side by side, with the
// school's current plan, its own prices and any open change request.
export async function GET(req: Request) {
  const gate = await requireSchoolAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await ensureCatalog();
    return ok({ data: await comparePlans(gate.actor) });
  } catch (err) {
    return handleError(err, "Failed to load plans.");
  }
}
