import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth-server";
import { SiteVisit } from "@/models/SiteVisit";
import { accountResolver } from "@/lib/visits/query";

type Ctx = { params: Promise<{ id: string }> };
const isId = (v: string) => /^[a-f\d]{24}$/i.test(v);

// GET /api/superadmin/visitors/:id -- one visit in full (every page with its
// time) plus the same visitor's other visits still on record.
export async function GET(req: Request, { params }: Ctx) {
  const auth = await requireSuperAdmin(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ success: false, message: "Visit not found." }, { status: 404 });
  try {
    await connectDB();
    const visit = await SiteVisit.findById(id).lean();
    if (!visit) return NextResponse.json({ success: false, message: "This visit is no longer on record." }, { status: 404 });

    const [others, totalVisits, first] = await Promise.all([
      SiteVisit.find({ visitorId: visit.visitorId, _id: { $ne: visit._id } })
        .sort({ startedAt: -1 })
        .limit(20)
        .select("startedAt lastSeenAt pageCount entryPath source sourceName city region country device browser user")
        .lean(),
      SiteVisit.countDocuments({ visitorId: visit.visitorId }),
      SiteVisit.findOne({ visitorId: visit.visitorId }).sort({ startedAt: 1 }).select("startedAt").lean(),
    ]);
    const account = await accountResolver([visit.user, ...others.map((o) => o.user)]);

    return NextResponse.json({
      success: true,
      data: {
        visit: { ...visit, account: account(visit.user) },
        visitor: { totalVisits, firstSeenAt: first?.startedAt ?? visit.startedAt },
        others: others.map((o) => ({ ...o, account: account(o.user) })),
      },
    });
  } catch (err) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : "Failed to load the visit." }, { status: 500 });
  }
}
