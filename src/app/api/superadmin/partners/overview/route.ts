import { connectDB } from "@/lib/db";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { getAdminSummary } from "@/lib/partners/analytics";
import { runPartnerHousekeeping } from "@/lib/partners/housekeeping";
import { handleError, ok } from "@/lib/partners/http";
import { PartnerApplication } from "@/models/partners/PartnerApplication";
import { PartnerRegistration } from "@/models/partners/PartnerRegistration";
import { PartnerWithdrawRequest } from "@/models/partners/PartnerWithdrawRequest";
import "@/models/partners/PartnerInfluencer";

// GET /api/superadmin/partners/overview -- Partner Management dashboard:
// KPI cards plus the short "needs attention" lists.
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    await runPartnerHousekeeping();
    const [summary, applications, registrations, withdrawals] = await Promise.all([
      getAdminSummary(),
      PartnerApplication.find({ status: { $in: ["pending", "info_requested"] } }).sort({ createdAt: -1 }).limit(5).select("applicationNo fullName primaryPlatform followers status createdAt").lean(),
      PartnerRegistration.find().sort({ createdAt: -1 }).limit(6).select("schoolName contactName city code status createdAt").lean(),
      PartnerWithdrawRequest.find({ status: { $in: ["pending", "approved"] } }).sort({ createdAt: 1 }).limit(5).populate("influencerId", "name").select("requestNo amount status createdAt influencerId").lean(),
    ]);
    return ok({ data: { summary, applications, registrations, withdrawals } });
  } catch (err) {
    return handleError(err, "Failed to load the partner overview.");
  }
}
