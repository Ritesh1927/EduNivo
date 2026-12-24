import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth-server";
import { Admin } from "@/models/Admin";
import { Parent } from "@/models/Parent";
import { SiteVisit } from "@/models/SiteVisit";
import { Teacher } from "@/models/Teacher";
import { VISIT_CHANNELS, VISIT_DEVICES } from "@/lib/visits/shared";
import { accountResolver, areaFilter, countryCodesMatching, escapeRegex, parseArea, parseRange, rangeBounds } from "@/lib/visits/query";

// GET /api/superadmin/visitors?range=&area=&kind=&source=&device=&q=&page=&limit=
// The visit log, newest first. kind = new | returning | signed-in.
// &export=1 returns up to EXPORT_LIMIT rows in one go for the CSV download.
const EXPORT_LIMIT = 5000;

export async function GET(req: Request) {
  const auth = await requireSuperAdmin(req);
  if ("error" in auth) return auth.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const exporting = sp.get("export") === "1";
    const page = exporting ? 1 : Math.max(1, Number(sp.get("page")) || 1);
    const limit = exporting ? EXPORT_LIMIT : Math.min(100, Math.max(5, Number(sp.get("limit")) || 25));
    const { from } = rangeBounds(parseRange(sp.get("range")));

    const and: Record<string, unknown>[] = [{ startedAt: { $gte: from } }, areaFilter(parseArea(sp.get("area")))];
    const kind = sp.get("kind");
    if (kind === "new") and.push({ returning: false });
    else if (kind === "returning") and.push({ returning: true });
    else if (kind === "signed-in") and.push({ "user.id": { $type: "objectId" } });
    const source = sp.get("source");
    if (source && (VISIT_CHANNELS as readonly string[]).includes(source)) and.push({ source });
    const device = sp.get("device");
    if (device && (VISIT_DEVICES as readonly string[]).includes(device)) and.push({ device });

    const q = (sp.get("q") ?? "").trim().slice(0, 80);
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      // Names live on the accounts, not the visits: find matching schools and people first.
      const [admins, teachers, parents] = await Promise.all([
        Admin.find({ $or: [{ schoolName: rx }, { name: rx }] }).select("_id").limit(200).lean(),
        Teacher.find({ name: rx }).select("_id").limit(200).lean(),
        Parent.find({ name: rx }).select("_id").limit(200).lean(),
      ]);
      const adminIds = admins.map((a) => a._id);
      const or: Record<string, unknown>[] = [
        { ip: rx }, { city: rx }, { region: rx }, { entryPath: rx }, { exitPath: rx }, { "pages.path": rx },
        { sourceName: rx }, { referrer: rx }, { "utm.campaign": rx }, { browser: rx }, { os: rx }, { deviceModel: rx },
        { visitorId: rx },
      ];
      const countries = countryCodesMatching(rx);
      if (/^[a-z]{2}$/i.test(q)) countries.push(q.toUpperCase());
      if (countries.length) or.push({ country: { $in: countries } });
      if (adminIds.length) or.push({ "user.schoolId": { $in: adminIds } }, { "user.id": { $in: adminIds } });
      const people = [...teachers, ...parents].map((p) => p._id);
      if (people.length) or.push({ "user.id": { $in: people } });
      and.push({ $or: or });
    }
    const filter = { $and: and };

    const [rows, total] = await Promise.all([
      SiteVisit.find(filter).sort({ startedAt: -1 }).skip((page - 1) * limit).limit(limit).select("-pages").lean(),
      SiteVisit.countDocuments(filter),
    ]);
    const account = await accountResolver(rows.map((r) => r.user));

    return NextResponse.json({
      success: true,
      data: rows.map((r) => ({ ...r, account: account(r.user) })),
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
      ...(exporting ? { truncated: total > EXPORT_LIMIT } : {}),
    });
  } catch (err) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : "Failed to load visits." }, { status: 500 });
  }
}
