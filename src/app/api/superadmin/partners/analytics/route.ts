import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { getAdminAnalytics, getAdminSummary, type AnalyticsRange } from "@/lib/partners/analytics";
import { handleError, ok } from "@/lib/partners/http";

const RANGES: AnalyticsRange[] = ["30d", "90d", "12m", "all"];

// GET /api/superadmin/partners/analytics?range=30d|90d|12m|all
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const raw = new URL(req.url).searchParams.get("range") as AnalyticsRange | null;
    const range = raw && RANGES.includes(raw) ? raw : "12m";
    const [summary, analytics] = await Promise.all([getAdminSummary(), getAdminAnalytics(range)]);
    return ok({ data: { range, summary, ...analytics } });
  } catch (err) {
    return handleError(err, "Failed to load analytics.");
  }
}
