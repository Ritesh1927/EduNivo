import { z } from "zod";
import { connectDB } from "@/lib/db";
import { escapeRegex } from "@/lib/helpers";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { clearPartnerCache } from "@/lib/partners/cache";
import { handleError, isObjectId, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { approveCommission } from "@/lib/partners/wallet";
import { COMMISSION_STATUSES, PartnerCommission } from "@/models/partners/PartnerCommission";
import "@/models/partners/PartnerInfluencer";

// GET  /api/superadmin/partners/commissions?status=&influencerId=&search=&page=
// POST /api/superadmin/partners/commissions  { action: "approve_many", ids: [...] }
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp);
    const filter: Record<string, unknown> = {};
    const status = sp.get("status");
    if (status && (COMMISSION_STATUSES as readonly string[]).includes(status)) filter.status = status;
    const influencerId = sp.get("influencerId");
    if (isObjectId(influencerId)) filter.influencerId = influencerId;
    const search = sp.get("search")?.trim();
    if (search) filter.$or = [{ schoolName: { $regex: escapeRegex(search), $options: "i" } }, { code: { $regex: escapeRegex(search.toUpperCase()) } }];

    const [rows, total, totals] = await Promise.all([
      PartnerCommission.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("influencerId", "name").lean(),
      PartnerCommission.countDocuments(filter),
      PartnerCommission.aggregate<{ _id: string; n: number; amount: number }>([{ $group: { _id: "$status", n: { $sum: 1 }, amount: { $sum: "$amount" } } }]),
    ]);
    return ok({ data: rows, totals: Object.fromEntries(totals.map((t) => [t._id, { count: t.n, amount: t.amount }])), pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load commissions.");
  }
}

const bulkSchema = z.object({ action: z.literal("approve_many"), ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(100) });

export async function POST(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { ids } = bulkSchema.parse(await req.json().catch(() => null));
    await connectDB();
    let approved = 0;
    for (const id of ids) {
      try {
        await approveCommission(id, gate.admin.name);
        approved++;
      } catch {
        // Already processed by someone else -- skip it.
      }
    }
    clearPartnerCache();
    return ok({ message: `${approved} commission${approved === 1 ? "" : "s"} approved.`, data: { approved } });
  } catch (err) {
    return handleError(err, "Failed to approve commissions.");
  }
}
