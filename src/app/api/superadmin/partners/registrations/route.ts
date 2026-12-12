import { connectDB } from "@/lib/db";
import { escapeRegex } from "@/lib/helpers";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { handleError, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { PartnerRegistration } from "@/models/partners/PartnerRegistration";
import "@/models/partners/PartnerInfluencer";

// GET /api/superadmin/partners/registrations?status=new|converted&search=&page=
// School sign-up requests from the public /register page.
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp);
    const filter: Record<string, unknown> = {};
    const status = sp.get("status");
    if (status === "new" || status === "converted") filter.status = status;
    const search = sp.get("search")?.trim();
    if (search) {
      const q = { $regex: escapeRegex(search), $options: "i" };
      filter.$or = [{ schoolName: q }, { email: q }, { contactName: q }, { code: q }];
    }
    const [rows, total] = await Promise.all([
      PartnerRegistration.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("influencerId", "name").select("-ipAddress -visitorId").lean(),
      PartnerRegistration.countDocuments(filter),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load registrations.");
  }
}
