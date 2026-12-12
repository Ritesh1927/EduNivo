import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth-server";
import { Lead, LEAD_STATUSES } from "@/models/Lead";

// GET /api/superadmin/leads?kind=demo|contact|newsletter&status=&q=&from=&to=&page=&limit=
// Website enquiries (homepage demo form, contact form, newsletter), newest first,
// plus counts for the page's KPI cards and tabs.
const KINDS = ["demo", "contact", "newsletter"] as const;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Records saved before statuses existed have none; they count as "new". */
const NEW_FILTER = { $or: [{ status: "new" }, { status: { $exists: false } }] };

export async function GET(req: Request) {
  const auth = await requireSuperAdmin(req);
  if ("error" in auth) return auth.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const limit = Math.min(100, Math.max(5, Number(sp.get("limit")) || 20));
    const kind = (KINDS as readonly string[]).includes(sp.get("kind") ?? "") ? sp.get("kind")! : "demo";

    const and: Record<string, unknown>[] = [{ kind }];
    const status = sp.get("status");
    if (status === "new") and.push(NEW_FILTER);
    else if (status && (LEAD_STATUSES as readonly string[]).includes(status)) and.push({ status });
    const q = (sp.get("q") ?? "").trim().slice(0, 80);
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      and.push({ $or: [{ schoolName: rx }, { contactPerson: rx }, { email: rx }, { phone: rx }, { city: rx }, { message: rx }] });
    }
    const from = sp.get("from") ? new Date(`${sp.get("from")}T00:00:00+05:30`) : null;
    const to = sp.get("to") ? new Date(`${sp.get("to")}T23:59:59.999+05:30`) : null;
    if ((from && !isNaN(+from)) || (to && !isNaN(+to))) {
      and.push({ createdAt: { ...(from && !isNaN(+from) ? { $gte: from } : {}), ...(to && !isNaN(+to) ? { $lte: to } : {}) } });
    }
    const filter = { $and: and };

    const startOfToday = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) + "T00:00:00+05:30");
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const [rows, total, byKind, newByKind, demoToday, demoWeek, demoConverted] = await Promise.all([
      Lead.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("-__v").lean(),
      Lead.countDocuments(filter),
      Lead.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$kind", n: { $sum: 1 } } }]),
      Lead.aggregate<{ _id: string; n: number }>([{ $match: NEW_FILTER }, { $group: { _id: "$kind", n: { $sum: 1 } } }]),
      Lead.countDocuments({ kind: "demo", createdAt: { $gte: startOfToday } }),
      Lead.countDocuments({ kind: "demo", createdAt: { $gte: weekAgo } }),
      Lead.countDocuments({ kind: "demo", status: "converted" }),
    ]);
    return NextResponse.json({
      success: true,
      data: rows.map((r) => ({ ...r, status: r.status ?? "new", notes: r.notes ?? "" })),
      counts: {
        total: Object.fromEntries(byKind.map((k) => [k._id, k.n])),
        new: Object.fromEntries(newByKind.map((k) => [k._id, k.n])),
        demoToday,
        demoWeek,
        demoConverted,
      },
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : "Failed to load enquiries." }, { status: 500 });
  }
}
