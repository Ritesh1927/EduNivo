import { connectDB } from "@/lib/db";
import { escapeRegex } from "@/lib/helpers";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { handleError, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { APPLICATION_STATUSES, PartnerApplication } from "@/models/partners/PartnerApplication";

// GET /api/superadmin/partners/applications?status=&search=&page=&limit=
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp);
    const filter: Record<string, unknown> = {};
    const status = sp.get("status");
    if (status && (APPLICATION_STATUSES as readonly string[]).includes(status)) filter.status = status;
    const search = sp.get("search")?.trim();
    if (search) {
      const q = { $regex: escapeRegex(search), $options: "i" };
      filter.$or = [{ fullName: q }, { email: q }, { applicationNo: q }, { city: q }];
    }
    const [rows, total, counts] = await Promise.all([
      PartnerApplication.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select("applicationNo fullName email phone city state primaryPlatform followers averageViews status createdAt").lean(),
      PartnerApplication.countDocuments(filter),
      PartnerApplication.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    ]);
    return ok({ data: rows, counts: Object.fromEntries(counts.map((c) => [c._id, c.n])), pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load applications.");
  }
}
