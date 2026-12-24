import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { SubUpgradeRequest } from "@/models/subscriptions/SubUpgradeRequest";

// GET /api/superadmin/subscriptions/upgrade-requests?status=open&schoolId=
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp, 20);
    const filter: Record<string, unknown> = {};
    const status = sp.get("status");
    if (status && ["open", "done", "declined"].includes(status)) filter.status = status;
    const schoolId = sp.get("schoolId");
    if (schoolId && /^[a-f\d]{24}$/i.test(schoolId)) filter.schoolId = schoolId;
    await connectDB();
    const [data, total, open] = await Promise.all([
      SubUpgradeRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      SubUpgradeRequest.countDocuments(filter),
      SubUpgradeRequest.countDocuments({ status: "open" }),
    ]);
    return ok({ data, open, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load requests.");
  }
}
