import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { cycleMonths, quoteFor, resolveSchoolId } from "@/lib/subscriptions/schools";
import { SUBSCRIPTION_CYCLES, type SubscriptionCycle } from "@/lib/subscriptions/options";
import { SubPackage } from "@/models/subscriptions/SubPackage";

// GET ?packageId=&cycle=&months= -- list vs negotiated price for this school.
export async function GET(req: Request, { params }: { params: Promise<{ schoolId: string }> }) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const schoolId = await resolveSchoolId((await params).schoolId);
    const sp = new URL(req.url).searchParams;
    const packageId = sp.get("packageId") || "";
    const cycle = (sp.get("cycle") || "yearly") as SubscriptionCycle;
    if (!isObjectId(schoolId) || !isObjectId(packageId) || !SUBSCRIPTION_CYCLES.includes(cycle)) return fail("Invalid quote request.", 400);
    await connectDB();
    const pkg = await SubPackage.findById(packageId).lean();
    if (!pkg) return fail("Package not found.", 404);
    const months = cycleMonths(cycle, Number(sp.get("months")) || 1);
    const q = await quoteFor(schoolId, pkg, months);
    return ok({ data: { months, list: q.list, negotiated: q.negotiated, hasCustomPricing: !!q.customPricing, customNote: q.customPricing?.notes || "" } });
  } catch (err) {
    return handleError(err, "Failed to get the price.");
  }
}
