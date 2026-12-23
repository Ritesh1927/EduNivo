"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AppWindow, ArrowDownRight, ArrowUpRight, Compass, DoorOpen, Eye, FileText, Footprints, Globe, Info, LogIn, MapPin, Minus, MonitorSmartphone, Radio,
  RefreshCw, School, Timer, Undo2, Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { timeAgo } from "@/lib/bugReports/client";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, KpiCard } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, SearchBox, Toolbar, usePagedList, useSaData } from "@/components/partners/admin/kit";
import { BreakdownPanel } from "@/components/super-admin/visitors/Breakdown";
import { TrafficChart, type TrafficMetric, type TrafficPoint } from "@/components/super-admin/visitors/TrafficChart";
import { VisitSheet } from "@/components/super-admin/visitors/VisitSheet";
import {
  CHANNEL_ICONS, DEVICE_ICONS, DEVICE_LABELS, browserLabel, countryName, fmtDate, fmtDuration, fmtNumber, fmtPct, fmtTime, locationLabel,
  osLabel, placeLabel, sourceLabel, visitSeconds, visitorLabel, type VisitRow,
} from "@/components/super-admin/visitors/format";
import {
  ACTIVE_NOW_MINUTES, CHANNEL_LABELS, RANGE_LABELS, VISIT_CHANNELS, VISIT_DEVICES, VISIT_IDLE_MINUTES, VISIT_RETENTION_DAYS,
  type VisitArea, type VisitChannel, type VisitDevice, type VisitRange,
} from "@/lib/visits/shared";

interface Stats {
  range: VisitRange;
  hourly: boolean;
  from: string;
  recordingSince: string | null;
  totals: {
    visits: number;
    visitors: number;
    pageViews: number;
    firstVisits: number;
    returningVisitors: number;
    bounceRate: number;
    avgDurationSec: number;
    pagesPerVisit: number;
    signedIn: number;
    pwa: number;
  };
  previous: { visits: number; visitors: number; pageViews: number } | null;
  activeNow: number;
  series: TrafficPoint[];
  channels: { key: VisitChannel; visits: number }[];
  sources: { channel: VisitChannel; name: string; visits: number }[];
  campaigns: { campaign: string; source: string; medium: string; visits: number }[];
  countries: { key: string; visits: number }[];
  cities: { city: string; region: string; country: string; visits: number }[];
  devices: { key: VisitDevice; visits: number }[];
  browsers: { key: string; visits: number }[];
  os: { key: string; visits: number }[];
  entryPages: { key: string; visits: number }[];
  pages: { key: string; visits: number; visitors: number }[];
  schools: { id: string; name: string; visits: number; users: number }[];
}

type Area = VisitArea | "all";
type Kind = "all" | "new" | "returning" | "signed-in";

const RANGE_TABS: { value: VisitRange; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];
const AREA_TABS: { value: Area; label: string }[] = [
  { value: "all", label: "All traffic" },
  { value: "website", label: "Website" },
  { value: "app", label: "App" },
];
/** The comparison period, phrased for "+12% vs …" and for when it had no visits. */
const PREVIOUS: Partial<Record<VisitRange, { vs: string; none: string }>> = {
  today: { vs: "this time yesterday", none: "None by this time yesterday" },
  "7d": { vs: "the previous 7 days", none: "None in the previous 7 days" },
  "30d": { vs: "the previous 30 days", none: "None in the previous 30 days" },
};
const METRICS: { value: TrafficMetric; label: string }[] = [
  { value: "visits", label: "Visits" },
  { value: "visitors", label: "Visitors" },
  { value: "pageViews", label: "Page views" },
];

const SELECT = "h-8 rounded-lg bg-card px-2 text-[12px] font-medium text-foreground ring-1 ring-border outline-none focus:ring-2 focus:ring-primary";
const isLive = (v: { lastSeenAt: string }) => Date.now() - new Date(v.lastSeenAt).getTime() < ACTIVE_NOW_MINUTES * 60_000;

/** "+12% vs the previous 7 days", with the direction icon carrying the colour (up is good). */
function Delta({ current, previous, period }: { current: number; previous: number; period: { vs: string; none: string } }) {
  if (previous === 0) return <span>{period.none}</span>;
  const change = (current - previous) / previous;
  const pct = Math.round(Math.abs(change) * 100);
  const Icon = pct === 0 ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1">
      <Icon className={cn("h-3.5 w-3.5", pct === 0 ? "text-muted-foreground" : change > 0 ? "text-success" : "text-destructive")} aria-hidden />
      <span className="font-semibold text-foreground">{pct === 0 ? "No change" : `${change > 0 ? "+" : "−"}${pct}%`}</span> vs {period.vs}
    </span>
  );
}

// Super Admin > Website > Visitors
export default function VisitorsPage() {
  const [range, setRange] = useState<VisitRange>("30d");
  const [area, setArea] = useState<Area>("all");
  const [metric, setMetric] = useState<TrafficMetric>("visits");
  const [kind, setKind] = useState<Kind>("all");
  const [source, setSource] = useState<VisitChannel | "">("");
  const [device, setDevice] = useState<VisitDevice | "">("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const stats = useSaData<Stats>(`/superadmin/visitors/stats?range=${range}&area=${area}`);
  const listQuery = { range, area, kind: kind === "all" ? undefined : kind, source: source || undefined, device: device || undefined, q: q || undefined };
  const list = usePagedList<VisitRow>("/superadmin/visitors", { ...listQuery, page });
  const s = stats.data;
  const firstLoad = !s && !stats.error;
  const refreshing = !!s && stats.loading;

  const { reload: reloadStats } = stats;
  const { reload: reloadList } = list;
  const refresh = () => {
    reloadStats();
    reloadList();
  };

  // Live-ish: refresh every minute while the tab is visible. The log only
  // refreshes on its first page with no visit open, so rows never shift
  // under someone reading them.
  const quietLog = page === 1 && !openId;
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      reloadStats();
      if (quietLog) reloadList();
    }, 60_000);
    return () => window.clearInterval(id);
  }, [reloadStats, reloadList, quietLog]);

  const resetPage = () => setPage(1);
  const period = PREVIOUS[range];
  const totals = s?.totals;
  const recordingStartedInRange = !!s?.recordingSince && new Date(s.recordingSince) > new Date(s.from);

  const columns = useMemo<Column<VisitRow>[]>(
    () => [
      {
        id: "when",
        header: "When",
        pinned: true,
        cell: (r) => (
          <div className="whitespace-nowrap">
            <p className="flex items-center gap-1.5 font-semibold text-foreground">
              {isLive(r) && (
                <span className="relative flex h-2 w-2" title="Active now">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                  <span className="sr-only">Active now</span>
                </span>
              )}
              {fmtDate(r.startedAt)}
            </p>
            <p className="text-[12px] text-muted-foreground">
              {fmtTime(r.startedAt)} · {timeAgo(r.startedAt)}
            </p>
          </div>
        ),
        csv: (r) => fmtDate(r.startedAt),
      },
      { id: "time", header: "Time (IST)", cell: () => null, csv: (r) => fmtTime(r.startedAt), defaultHidden: true },
      {
        id: "visitor",
        header: "Visitor",
        cell: (r) =>
          r.account ? (
            <div className="min-w-0 max-w-[190px]">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <LogIn className="h-3.5 w-3.5 shrink-0 text-info" aria-label="Signed in" />
                <span className="truncate">{r.account.name}</span>
              </p>
              <p className="truncate text-[12px] text-muted-foreground">
                {r.account.roleLabel}
                {r.account.schoolName ? ` · ${r.account.schoolName}` : ""}
              </p>
            </div>
          ) : (
            <div className="min-w-0">
              <p className="font-semibold whitespace-nowrap text-foreground">{visitorLabel(r.visitorId)}</p>
              <p className="text-[12px] text-muted-foreground">{r.returning ? "Returning" : "First visit"}</p>
            </div>
          ),
        csv: (r) => r.account?.name ?? visitorLabel(r.visitorId),
      },
      { id: "visitorId", header: "Visitor ID", cell: () => null, csv: (r) => r.visitorId, defaultHidden: true },
      { id: "returning", header: "Returning", cell: () => null, csv: (r) => (r.returning ? "Yes" : "No"), defaultHidden: true },
      { id: "role", header: "Role", cell: () => null, csv: (r) => r.account?.roleLabel ?? "", defaultHidden: true },
      { id: "school", header: "School", cell: () => null, csv: (r) => r.account?.schoolName ?? "", defaultHidden: true },
      {
        id: "location",
        header: "Location",
        cell: (r) => {
          const place = placeLabel(r);
          return (
            <div className="min-w-0 max-w-[200px]">
              <p className="truncate font-medium text-foreground" title={locationLabel(r)}>
                {place || (r.country ? countryName(r.country) : "Unknown location")}
              </p>
              <p className="truncate text-[12px] text-muted-foreground tabular-nums">{[place && r.country ? countryName(r.country) : "", r.ip].filter(Boolean).join(" · ") || "—"}</p>
            </div>
          );
        },
        csv: (r) => r.city,
      },
      { id: "region", header: "Region", cell: () => null, csv: (r) => r.region, defaultHidden: true },
      { id: "country", header: "Country", cell: () => null, csv: (r) => (r.country ? countryName(r.country) : ""), defaultHidden: true },
      {
        id: "source",
        header: "Source",
        cell: (r) => {
          const Icon = CHANNEL_ICONS[r.source];
          return (
            <div className="min-w-0 max-w-[170px]">
              <p className="flex items-center gap-1.5 font-medium text-foreground">
                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="truncate">{sourceLabel(r)}</span>
              </p>
              <p className="truncate text-[12px] text-muted-foreground">{r.utm.campaign || (r.sourceName ? CHANNEL_LABELS[r.source] : "Typed or bookmarked")}</p>
            </div>
          );
        },
        csv: (r) => CHANNEL_LABELS[r.source],
      },
      { id: "sourceName", header: "Source name", cell: () => null, csv: (r) => r.sourceName, defaultHidden: true },
      { id: "referrer", header: "Referrer", cell: () => null, csv: (r) => r.referrer, defaultHidden: true },
      { id: "utmSource", header: "UTM source", cell: () => null, csv: (r) => r.utm.source, defaultHidden: true },
      { id: "utmMedium", header: "UTM medium", cell: () => null, csv: (r) => r.utm.medium, defaultHidden: true },
      { id: "utmCampaign", header: "UTM campaign", cell: () => null, csv: (r) => r.utm.campaign, defaultHidden: true },
      {
        id: "pages",
        header: "Pages · time",
        cell: (r) => {
          const sec = visitSeconds(r);
          return (
            <div className="min-w-0 max-w-[220px]">
              <p className="truncate font-medium text-foreground" title={r.pageCount > 1 ? `${r.entryPath} → … → ${r.exitPath}` : r.entryPath}>
                {r.entryPath}
              </p>
              <p className="truncate text-[12px] text-muted-foreground">
                {r.pageCount} {r.pageCount === 1 ? "page" : "pages"}
                {sec >= 1 ? ` · ${fmtDuration(sec)}` : ""}
              </p>
            </div>
          );
        },
        csv: (r) => r.entryPath,
        headerClassName: "whitespace-nowrap",
      },
      { id: "exit", header: "Last page", cell: () => null, csv: (r) => r.exitPath, defaultHidden: true },
      { id: "pageCount", header: "Pages viewed", cell: () => null, csv: (r) => r.pageCount, defaultHidden: true },
      { id: "duration", header: "Time on site (seconds)", cell: () => null, csv: (r) => Math.round(visitSeconds(r)), defaultHidden: true },
      {
        id: "device",
        header: "Device",
        cell: (r) => {
          const Icon = DEVICE_ICONS[r.device];
          return (
            <div className="min-w-0 max-w-[160px]">
              <p className="flex items-center gap-1.5 font-medium whitespace-nowrap text-foreground">
                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label={DEVICE_LABELS[r.device]} />
                {r.browser || "Unknown"}
                {r.pwa && <AppWindow className="h-3.5 w-3.5 text-muted-foreground" aria-label="Installed app" />}
              </p>
              <p className="truncate text-[12px] text-muted-foreground">{osLabel(r)}</p>
            </div>
          );
        },
        csv: (r) => DEVICE_LABELS[r.device],
      },
      { id: "browser", header: "Browser", cell: () => null, csv: (r) => browserLabel(r), defaultHidden: true },
      { id: "os", header: "Operating system", cell: () => null, csv: (r) => osLabel(r), defaultHidden: true },
      { id: "screen", header: "Screen", cell: () => null, csv: (r) => r.screen, defaultHidden: true },
      { id: "language", header: "Language", cell: () => null, csv: (r) => r.language, defaultHidden: true },
      { id: "timezone", header: "Time zone", cell: () => null, csv: (r) => r.timezone, defaultHidden: true },
      { id: "app", header: "Installed app", cell: () => null, csv: (r) => (r.pwa ? "Yes" : "No"), defaultHidden: true },
      { id: "ip", header: "IP address", cell: () => null, csv: (r) => r.ip, defaultHidden: true },
      { id: "ua", header: "User agent", cell: () => null, csv: (r) => r.userAgent, defaultHidden: true },
      {
        id: "view",
        header: "",
        pinned: true,
        className: "text-right",
        cell: (r) => (
          <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setOpenId(r._id)} aria-label={`View visit by ${r.account?.name ?? visitorLabel(r.visitorId)}`}>
            <Eye /> View
          </Button>
        ),
      },
    ],
    [],
  );

  const exportAll = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams(Object.entries({ ...listQuery, export: "1" }).filter((e): e is [string, string] => !!e[1]));
      const json = await saRequest<{ data: VisitRow[]; truncated?: boolean }>(`/superadmin/visitors?${qs}`);
      exportCsv(json.data, columns, `edunivo-visits-${range}-${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}.csv`);
      if (json.truncated) toast.info(`Exported the newest ${fmtNumber(json.data.length)} visits`, { description: "Narrow the filters to export the rest." });
    } catch (err) {
      toast.error("Couldn't export", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setExporting(false);
    }
  };

  const filtered = kind !== "all" || !!source || !!device || !!q;

  return (
    <div>
      <AdminPageHeader
        title="Visitors"
        description={`Everyone who visits the EduNivo website and app: where they came from, where they are, what they opened. Kept for ${VISIT_RETENTION_DAYS} days; times in IST.`}
        icon={Footprints}
        actions={
          <Button variant="outline" className="rounded-xl" onClick={refresh}>
            <RefreshCw className={cn(refreshing && "animate-spin")} /> Refresh
          </Button>
        }
      />

      {/* One filter row: the range and traffic type scope everything below. */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterTabs label="Date range" value={range} onChange={(v) => { setRange(v); resetPage(); }} options={RANGE_TABS} />
        <FilterTabs label="Traffic" value={area} onChange={(v) => { setArea(v); resetPage(); }} options={AREA_TABS} />
      </div>
      {recordingStartedInRange && s?.recordingSince && (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-info/8 px-3.5 py-2.5 text-[12.5px] text-foreground ring-1 ring-info/20">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden />
          Recording started {fmtDate(s.recordingSince)} at {fmtTime(s.recordingSince)}, so these figures cover visits from then on.
        </p>
      )}

      {stats.error && !s ? (
        <AdminPanel className="mb-6">
          <ErrorBlock message={stats.error} onRetry={reloadStats} />
        </AdminPanel>
      ) : (
        <>
          <section aria-label="Key metrics" className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiCard
              loading={firstLoad}
              label="Visits"
              value={fmtNumber(totals?.visits ?? 0)}
              icon={Footprints}
              tone="primary"
              hint={s?.previous && period ? <Delta current={totals?.visits ?? 0} previous={s.previous.visits} period={period} /> : RANGE_LABELS[range]}
            />
            <KpiCard
              loading={firstLoad}
              label="Unique visitors"
              value={fmtNumber(totals?.visitors ?? 0)}
              icon={Users}
              tone="info"
              hint={`${fmtNumber(totals?.firstVisits ?? 0)} new · ${fmtNumber(totals?.returningVisitors ?? 0)} returning`}
            />
            <KpiCard
              loading={firstLoad}
              label="Page views"
              value={fmtNumber(totals?.pageViews ?? 0)}
              icon={FileText}
              tone="accent"
              hint={`${(totals?.pagesPerVisit ?? 0).toFixed(1)} pages per visit`}
            />
            <KpiCard
              loading={firstLoad}
              label="Active now"
              value={fmtNumber(s?.activeNow ?? 0)}
              icon={Radio}
              tone="success"
              hint={`Visitors in the last ${ACTIVE_NOW_MINUTES} minutes`}
            />
          </section>

          <AdminPanel
            title="Traffic"
            description={s?.hourly ? "Per hour today (IST)" : `Per day, ${RANGE_LABELS[range].toLowerCase()}`}
            icon={Globe}
            className="mb-6"
            wrapActions
            actions={<FilterTabs label="Chart shows" value={metric} onChange={setMetric} options={METRICS} />}
          >
            <div className={cn("transition-opacity", refreshing && "opacity-60")}>
              {firstLoad ? (
                <div className="h-72 animate-pulse rounded-xl bg-muted/50" />
              ) : !s?.series.length ? (
                <div className="flex h-72 items-center justify-center">
                  <EmptyBlock icon={Footprints} title="No visits recorded yet" description="The chart fills in as people open the website and app." />
                </div>
              ) : (
                <TrafficChart data={s.series} metric={metric} hourly={s.hourly} />
              )}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border/60 pt-4 sm:grid-cols-4">
              {[
                { icon: Timer, label: "Average visit", value: fmtDuration(totals?.avgDurationSec ?? 0) },
                { icon: Undo2, label: "Left after one page", value: fmtPct(totals?.bounceRate ?? 0) },
                { icon: LogIn, label: "Signed-in visits", value: fmtNumber(totals?.signedIn ?? 0) },
                { icon: AppWindow, label: "From the installed app", value: fmtNumber(totals?.pwa ?? 0) },
              ].map((m) => (
                <div key={m.label} className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <m.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <dt className="truncate text-[11.5px] font-medium text-muted-foreground">{m.label}</dt>
                    <dd className="font-heading text-[16px] font-bold text-foreground">{firstLoad ? "…" : m.value}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </AdminPanel>

          <div className="mb-6 grid gap-6 lg:grid-cols-2">
            <BreakdownPanel
              title="Pages"
              icon={FileText}
              loading={firstLoad}
              refreshing={refreshing}
              tabs={[
                {
                  id: "top",
                  label: "Most viewed",
                  unit: "views",
                  total: totals?.pageViews,
                  rows: (s?.pages ?? []).map((p) => ({ key: p.key, label: p.key, title: p.key, sub: `${fmtNumber(p.visitors)} ${p.visitors === 1 ? "visitor" : "visitors"}`, value: p.visits })),
                },
                {
                  id: "entry",
                  label: "Landing",
                  unit: "visits",
                  total: totals?.visits,
                  rows: (s?.entryPages ?? []).map((p) => ({ key: p.key, label: p.key, title: p.key, icon: DoorOpen, value: p.visits })),
                  empty: "No visits in this period yet.",
                },
              ]}
            />
            <BreakdownPanel
              title="Sources"
              icon={Compass}
              loading={firstLoad}
              refreshing={refreshing}
              tabs={[
                {
                  id: "channels",
                  label: "Channels",
                  unit: "visits",
                  total: totals?.visits,
                  rows: (s?.channels ?? []).map((c) => ({ key: c.key, label: CHANNEL_LABELS[c.key] ?? c.key, icon: CHANNEL_ICONS[c.key], value: c.visits })),
                },
                {
                  id: "sources",
                  label: "Sites",
                  unit: "visits",
                  total: totals?.visits,
                  rows: (s?.sources ?? []).map((c) => ({
                    key: `${c.channel}:${c.name}`,
                    label: sourceLabel({ source: c.channel, sourceName: c.name }),
                    sub: c.name ? CHANNEL_LABELS[c.channel] : undefined,
                    icon: CHANNEL_ICONS[c.channel],
                    value: c.visits,
                  })),
                },
                {
                  id: "campaigns",
                  label: "Campaigns",
                  unit: "visits",
                  total: totals?.visits,
                  rows: (s?.campaigns ?? []).map((c) => ({ key: c.campaign, label: c.campaign, sub: [c.source, c.medium].filter(Boolean).join(" / "), value: c.visits })),
                  empty: "No visits from tagged links (utm_campaign) yet.",
                },
              ]}
            />
            <BreakdownPanel
              title="Locations"
              icon={MapPin}
              loading={firstLoad}
              refreshing={refreshing}
              tabs={[
                {
                  id: "cities",
                  label: "Cities",
                  unit: "visits",
                  total: totals?.visits,
                  rows: (s?.cities ?? []).map((c) => ({ key: `${c.city}|${c.region}|${c.country}`, label: c.city, sub: [c.region, c.country ? countryName(c.country) : ""].filter(Boolean).join(", "), value: c.visits })),
                  empty: "No locations yet. They appear once visits arrive through the live site.",
                },
                {
                  id: "countries",
                  label: "Countries",
                  unit: "visits",
                  total: totals?.visits,
                  rows: (s?.countries ?? []).map((c) => ({ key: c.key || "unknown", label: c.key ? countryName(c.key) : "Unknown", value: c.visits })),
                },
              ]}
            />
            <BreakdownPanel
              title="Devices"
              icon={MonitorSmartphone}
              loading={firstLoad}
              refreshing={refreshing}
              tabs={[
                {
                  id: "type",
                  label: "Type",
                  unit: "visits",
                  total: totals?.visits,
                  rows: (s?.devices ?? []).map((d) => ({ key: d.key, label: DEVICE_LABELS[d.key] ?? d.key, icon: DEVICE_ICONS[d.key], value: d.visits })),
                },
                {
                  id: "browsers",
                  label: "Browsers",
                  unit: "visits",
                  total: totals?.visits,
                  rows: (s?.browsers ?? []).map((d) => ({ key: d.key || "unknown", label: d.key || "Unknown", value: d.visits })),
                },
                {
                  id: "os",
                  label: "Systems",
                  unit: "visits",
                  total: totals?.visits,
                  rows: (s?.os ?? []).map((d) => ({ key: d.key || "unknown", label: d.key || "Unknown", value: d.visits })),
                },
              ]}
            />
            <BreakdownPanel
              title="Schools using the app"
              icon={School}
              className="lg:col-span-2"
              loading={firstLoad}
              refreshing={refreshing}
              tabs={[
                {
                  id: "schools",
                  label: "Schools",
                  unit: "visits",
                  total: totals?.signedIn,
                  rows: (s?.schools ?? []).map((sc) => ({ key: sc.id, label: sc.name, sub: `${fmtNumber(sc.users)} ${sc.users === 1 ? "person" : "people"} signed in`, value: sc.visits })),
                  empty: "No signed-in visits in this period yet.",
                },
              ]}
            />
          </div>
        </>
      )}

      <AdminPanel bodyClassName="p-0">
        <Toolbar>
          <FilterTabs
            label="Visitor type"
            value={kind}
            onChange={(v) => {
              setKind(v);
              resetPage();
            }}
            options={[
              { value: "all", label: "All" },
              { value: "new", label: "First visits" },
              { value: "returning", label: "Returning" },
              { value: "signed-in", label: "Signed in" },
            ]}
          />
          <ExportButton onClick={exportAll} disabled={exporting || !list.rows.length} />
        </Toolbar>

        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-3 sm:px-5">
          <SearchBox
            placeholder="Search IP, city, page, source, school or person…"
            onSearch={(v) => {
              setQ(v);
              resetPage();
            }}
            className="w-full sm:w-80"
          />
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <label className="sr-only" htmlFor="vs-source">Source</label>
            <select id="vs-source" className={SELECT} value={source} onChange={(e) => { setSource(e.target.value as VisitChannel | ""); resetPage(); }}>
              <option value="">All sources</option>
              {VISIT_CHANNELS.map((c) => (
                <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="vs-device">Device</label>
            <select id="vs-device" className={SELECT} value={device} onChange={(e) => { setDevice(e.target.value as VisitDevice | ""); resetPage(); }}>
              <option value="">All devices</option>
              {VISIT_DEVICES.map((d) => (
                <option key={d} value={d}>{DEVICE_LABELS[d]}</option>
              ))}
            </select>
          </div>
        </div>

        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={reloadList} />
        ) : (
          <div className={cn("transition-opacity", list.loading && !list.firstLoad && "opacity-60")}>
            <DataTable
              columns={columns.filter((col) => !col.defaultHidden)}
              rows={list.rows}
              rowKey={(r) => r._id}
              loading={list.firstLoad}
              minWidth={980}
              empty={
                <EmptyBlock
                  icon={Footprints}
                  title={filtered ? "No visits match these filters" : "No visits in this period yet"}
                  description={filtered ? "Try a wider date range or clear the filters." : "Visits to the website and app appear here within seconds."}
                />
              }
            />
          </div>
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>

      <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
        A visit ends after {VISIT_IDLE_MINUTES} minutes without activity. Visits are deleted automatically after {VISIT_RETENTION_DAYS} days. Search engine bots, automated
        browsers and anyone signed in to this console aren&apos;t counted. Locations are approximate, from the visitor&apos;s IP address:{" "}
        <a href="https://db-ip.com" target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
          IP Geolocation by DB-IP
        </a>
        .
      </p>

      <VisitSheet visitId={openId} onClose={() => setOpenId(null)} onOpenVisit={setOpenId} />
    </div>
  );
}
