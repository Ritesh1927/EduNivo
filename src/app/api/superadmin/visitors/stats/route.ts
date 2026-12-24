import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth-server";
import { Admin } from "@/models/Admin";
import { SiteVisit } from "@/models/SiteVisit";
import { ACTIVE_NOW_MINUTES } from "@/lib/visits/shared";
import { IST, areaFilter, parseArea, parseRange, rangeBounds } from "@/lib/visits/query";

// GET /api/superadmin/visitors/stats?range=today|7d|30d|90d&area=all|website|app
// Everything above the visit log: headline numbers (with the previous period
// for comparison), visits over time, and the top pages / sources / places /
// devices / schools. One aggregation pass over the range.

type Row = { _id: unknown; visits: number };
const APP_PAGE = /^\/(dashboard|login|partner)(\/|$)/;

export async function GET(req: Request) {
  const auth = await requireSuperAdmin(req);
  if ("error" in auth) return auth.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const range = parseRange(sp.get("range"));
    const area = parseArea(sp.get("area"));
    const now = new Date();
    const { from, previous } = rangeBounds(range, now);
    const scope = areaFilter(area);
    const hourly = range === "today";
    const bucket = { $dateToString: { format: hourly ? "%H" : "%Y-%m-%d", date: "$startedAt", timezone: IST } };
    const top = (n: number) => [{ $sort: { visits: -1 as const, _id: 1 as const } }, { $limit: n }];
    // Only pages of the chosen area count towards "top pages".
    const pageScope = area === "all" ? [] : [{ $match: { "pages.path": area === "app" ? APP_PAGE : { $not: APP_PAGE } } }];

    const [facetResult, prevResult, activeResult, oldest] = await Promise.all([
      SiteVisit.aggregate([
        { $match: { startedAt: { $gte: from }, ...scope } },
        {
          $project: {
            visitorId: 1, startedAt: 1, lastSeenAt: 1, pageCount: 1, returning: 1, pwa: 1, user: 1, source: 1, sourceName: 1,
            "utm.campaign": 1, "utm.source": 1, "utm.medium": 1, country: 1, region: 1, city: 1, device: 1, browser: 1, os: 1, entryPath: 1, "pages.path": 1,
          },
        },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  visits: { $sum: 1 },
                  pageViews: { $sum: "$pageCount" },
                  bounces: { $sum: { $cond: [{ $lte: ["$pageCount", 1] }, 1, 0] } },
                  durationMs: { $sum: { $subtract: ["$lastSeenAt", "$startedAt"] } },
                  firstVisits: { $sum: { $cond: ["$returning", 0, 1] } },
                  signedIn: { $sum: { $cond: [{ $eq: [{ $type: "$user.id" }, "objectId"] }, 1, 0] } },
                  pwa: { $sum: { $cond: ["$pwa", 1, 0] } },
                },
              },
            ],
            visitors: [{ $group: { _id: "$visitorId" } }, { $count: "n" }],
            series: [
              { $group: { _id: { b: bucket, v: "$visitorId" }, visits: { $sum: 1 }, pageViews: { $sum: "$pageCount" } } },
              { $group: { _id: "$_id.b", visitors: { $sum: 1 }, visits: { $sum: "$visits" }, pageViews: { $sum: "$pageViews" } } },
            ],
            channels: [{ $group: { _id: "$source", visits: { $sum: 1 } } }, ...top(20)],
            sources: [{ $group: { _id: { channel: "$source", name: "$sourceName" }, visits: { $sum: 1 } } }, ...top(10)],
            campaigns: [
              { $match: { "utm.campaign": { $nin: ["", null] } } },
              { $group: { _id: "$utm.campaign", visits: { $sum: 1 }, source: { $first: "$utm.source" }, medium: { $first: "$utm.medium" } } },
              ...top(10),
            ],
            countries: [{ $group: { _id: "$country", visits: { $sum: 1 } } }, ...top(10)],
            cities: [{ $match: { city: { $ne: "" } } }, { $group: { _id: { city: "$city", region: "$region", country: "$country" }, visits: { $sum: 1 } } }, ...top(10)],
            devices: [{ $group: { _id: "$device", visits: { $sum: 1 } } }, ...top(5)],
            browsers: [{ $group: { _id: "$browser", visits: { $sum: 1 } } }, ...top(8)],
            os: [{ $group: { _id: "$os", visits: { $sum: 1 } } }, ...top(8)],
            entryPages: [{ $group: { _id: "$entryPath", visits: { $sum: 1 } } }, ...top(10)],
            pages: [
              { $unwind: "$pages" },
              ...pageScope,
              { $group: { _id: { p: "$pages.path", v: "$visitorId" }, views: { $sum: 1 } } },
              { $group: { _id: "$_id.p", visits: { $sum: "$views" }, visitors: { $sum: 1 } } },
              ...top(10),
            ],
            schools: [
              { $match: { "user.schoolId": { $type: "objectId" } } },
              { $group: { _id: { s: "$user.schoolId", u: "$user.id" }, visits: { $sum: 1 } } },
              { $group: { _id: "$_id.s", users: { $sum: 1 }, visits: { $sum: "$visits" } } },
              ...top(10),
            ],
          },
        },
      ]),
      previous
        ? SiteVisit.aggregate([
            { $match: { startedAt: { $gte: previous.from, $lt: previous.to }, ...scope } },
            { $group: { _id: "$visitorId", visits: { $sum: 1 }, pageViews: { $sum: "$pageCount" } } },
            { $group: { _id: null, visitors: { $sum: 1 }, visits: { $sum: "$visits" }, pageViews: { $sum: "$pageViews" } } },
          ])
        : Promise.resolve([]),
      SiteVisit.aggregate([
        { $match: { lastSeenAt: { $gte: new Date(now.getTime() - ACTIVE_NOW_MINUTES * 60_000) }, ...scope } },
        { $group: { _id: "$visitorId" } },
        { $count: "n" },
      ]),
      SiteVisit.findOne().sort({ startedAt: 1 }).select("startedAt").lean(),
    ]);

    const f = facetResult[0] ?? {};
    const t = f.totals?.[0] ?? { visits: 0, pageViews: 0, bounces: 0, durationMs: 0, firstVisits: 0, signedIn: 0, pwa: 0 };
    const visitors = f.visitors?.[0]?.n ?? 0;

    // Every hour (today, up to now) or every day of the range, zeros included
    // -- but only from the first recorded visit on: before that there is no
    // data, which is not the same as no visitors.
    const recordingSince: Date | null = oldest?.startedAt ?? null;
    const seriesFrom = recordingSince && recordingSince > from ? recordingSince : from;
    // hourCycle h23, not hour12:false: some engines print midnight as "24" with the latter.
    const hourOf = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: IST }).format(d));
    const byBucket = new Map<string, { visits: number; visitors: number; pageViews: number }>((f.series ?? []).map((s: { _id: string; visits: number; visitors: number; pageViews: number }) => [s._id, s]));
    const keys: string[] = [];
    if (hourly) {
      for (let h = seriesFrom > from ? hourOf(seriesFrom) : 0; h <= hourOf(now); h++) keys.push(String(h).padStart(2, "0"));
    } else {
      const firstDay = new Date(`${seriesFrom.toLocaleDateString("en-CA", { timeZone: IST })}T00:00:00+05:30`);
      for (let d = firstDay; d <= now; d = new Date(d.getTime() + 86_400_000)) keys.push(d.toLocaleDateString("en-CA", { timeZone: IST }));
    }
    const series = recordingSince
      ? keys.map((key) => ({ key, visits: byBucket.get(key)?.visits ?? 0, visitors: byBucket.get(key)?.visitors ?? 0, pageViews: byBucket.get(key)?.pageViews ?? 0 }))
      : [];
    // Compare only with a previous period that was fully recorded.
    const comparable = !!previous && !!recordingSince && recordingSince <= previous.from;

    const schoolRows: { _id: string; visits: number; users: number }[] = (f.schools ?? []).map((s: { _id: unknown; visits: number; users: number }) => ({ ...s, _id: String(s._id) }));
    const schoolNames = new Map(
      (schoolRows.length ? await Admin.find({ _id: { $in: schoolRows.map((s) => s._id) } }).select("schoolName").lean() : []).map((a) => [String(a._id), a.schoolName]),
    );
    const named = (rows: Row[] | undefined) => (rows ?? []).map((r) => ({ key: String(r._id ?? ""), visits: r.visits }));
    const prev = prevResult[0];

    return NextResponse.json({
      success: true,
      data: {
        range,
        area,
        from,
        hourly,
        recordingSince,
        totals: {
          visits: t.visits,
          visitors,
          pageViews: t.pageViews,
          firstVisits: t.firstVisits,
          returningVisitors: Math.max(0, visitors - t.firstVisits),
          bounceRate: t.visits ? t.bounces / t.visits : 0,
          avgDurationSec: t.visits ? Math.round(t.durationMs / t.visits / 1000) : 0,
          pagesPerVisit: t.visits ? t.pageViews / t.visits : 0,
          signedIn: t.signedIn,
          pwa: t.pwa,
        },
        previous: comparable ? { visits: prev?.visits ?? 0, visitors: prev?.visitors ?? 0, pageViews: prev?.pageViews ?? 0 } : null,
        activeNow: activeResult[0]?.n ?? 0,
        series,
        channels: named(f.channels),
        sources: (f.sources ?? []).map((r: { _id: { channel: string; name: string }; visits: number }) => ({ channel: r._id.channel, name: r._id.name, visits: r.visits })),
        campaigns: (f.campaigns ?? []).map((r: { _id: string; visits: number; source: string; medium: string }) => ({ campaign: r._id, source: r.source, medium: r.medium, visits: r.visits })),
        countries: named(f.countries),
        cities: (f.cities ?? []).map((r: { _id: { city: string; region: string; country: string }; visits: number }) => ({ ...r._id, visits: r.visits })),
        devices: named(f.devices),
        browsers: named(f.browsers),
        os: named(f.os),
        entryPages: named(f.entryPages),
        pages: (f.pages ?? []).map((r: { _id: string; visits: number; visitors: number }) => ({ key: r._id, visits: r.visits, visitors: r.visitors })),
        schools: schoolRows.map((s) => ({ id: String(s._id), name: schoolNames.get(String(s._id)) || "Deleted school", visits: s.visits, users: s.users })),
      },
    });
  } catch (err) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : "Failed to load visitor stats." }, { status: 500 });
  }
}
