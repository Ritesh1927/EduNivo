"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Ban, BarChart3, CheckCircle2, CircleDollarSign, ClipboardList, Clock, Coins, Filter, IndianRupee, Megaphone, TicketPercent, TrendingUp, Trophy, UserCheck, UserMinus, UsersRound,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatINR } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, KpiCard } from "@/components/super-admin/ui";
import { FilterTabs, PLATFORM_LABELS, useSaData } from "@/components/partners/admin/kit";
import { Funnel } from "@/components/partners/shared/Funnel";
import { MonthlyBars, TrendChart } from "@/components/partners/shared/LazyCharts";

type Range = "30d" | "90d" | "12m" | "all";

interface Analytics {
  summary: {
    applications: { total: number; pending: number; approved: number; rejected: number };
    influencers: { total: number; active: number; inactive: number };
    promoCodes: { total: number; active: number };
    revenue: number;
    partnerRevenue: number;
    commissionPaid: number;
    pendingCommission: number;
    payableCommission: number;
  };
  funnel: { stage: string; value: number }[];
  revenueTrend: { label: string; revenue: number; commission: number }[];
  monthlyRegistrations: { label: string; registrations: number; schools: number }[];
  topInfluencers: { id: string; name: string; platform: string; clicks: number; schools: number; paid: number; revenue: number }[];
  topCampaigns: { id: string; name: string; clicks: number; schools: number; paid: number; revenue: number; conversion: number }[];
  topPromoCodes: { id: string; code: string; clicks: number; schools: number; paid: number; revenue: number }[];
}

const RANGE_LABEL: Record<Range, string> = { "30d": "last 30 days", "90d": "last 90 days", "12m": "last 12 months", all: "all time" };

function RankTable({ rows, empty }: { rows: { key: string; name: ReactNode; sub?: string; schools: number; paid: number; revenue: number; extra?: string }[]; empty: string }) {
  if (!rows.length) return <EmptyBlock icon={Trophy} title={empty} />;
  return (
    <ol className="divide-y divide-border/60">
      {rows.map((r, i) => (
        <li key={r.key} className="flex items-center gap-3 px-5 py-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-[12px] font-bold text-primary tabular-nums">{i + 1}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold">{r.name}</span>
            <span className="block truncate text-[12px] text-muted-foreground">{[r.sub, `${r.schools} schools`, `${r.paid} paid`, r.extra].filter(Boolean).join(" · ")}</span>
          </span>
          <span className="font-heading text-[14px] font-bold tabular-nums">{formatINR(r.revenue)}</span>
        </li>
      ))}
    </ol>
  );
}

// Super Admin > Partner Management > Analytics
export default function PartnerAnalyticsPage() {
  const [range, setRange] = useState<Range>("12m");
  const { data, error, loading, reload } = useSaData<Analytics>(`/superadmin/partners/analytics?range=${range}`);
  const s = data?.summary;
  const busy = loading && !data;

  return (
    <div>
      <AdminPageHeader
        title="Analytics"
        description="How partners turn clicks into paying schools."
        icon={BarChart3}
        actions={<FilterTabs label="Date range" value={range} onChange={setRange} options={[{ value: "30d", label: "30 days" }, { value: "90d", label: "90 days" }, { value: "12m", label: "12 months" }, { value: "all", label: "All time" }]} />}
      />
      {error && !data ? (
        <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-6">
            <KpiCard loading={busy} label="Applications" value={s?.applications.total ?? 0} icon={ClipboardList} />
            <KpiCard loading={busy} label="Approved" value={s?.applications.approved ?? 0} icon={CheckCircle2} tone="success" />
            <KpiCard loading={busy} label="Rejected" value={s?.applications.rejected ?? 0} icon={Ban} tone="danger" />
            <KpiCard loading={busy} label="Pending" value={s?.applications.pending ?? 0} icon={Clock} tone="warning" />
            <KpiCard loading={busy} label="Influencers" value={s?.influencers.total ?? 0} icon={UsersRound} tone="accent" />
            <KpiCard loading={busy} label="Active" value={s?.influencers.active ?? 0} icon={UserCheck} tone="success" />
            <KpiCard loading={busy} label="Inactive" value={s?.influencers.inactive ?? 0} icon={UserMinus} tone="info" />
            <KpiCard loading={busy} label="Total promo codes" value={s?.promoCodes.total ?? 0} icon={TicketPercent} tone="info" hint={`${s?.promoCodes.active ?? 0} usable`} />
            <KpiCard loading={busy} label="Revenue" value={formatINR(s?.revenue ?? 0)} icon={IndianRupee} hint="All schools" />
            <KpiCard loading={busy} label="Partner revenue" value={formatINR(s?.partnerRevenue ?? 0)} icon={TrendingUp} tone="success" />
            <KpiCard loading={busy} label="Commission paid" value={formatINR(s?.commissionPaid ?? 0)} icon={CircleDollarSign} tone="accent" />
            <KpiCard loading={busy} label="Pending commission" value={formatINR(s?.pendingCommission ?? 0)} icon={Coins} tone="warning" />
          </div>
          <p className="-mt-2 text-[12px] text-muted-foreground">Cards are all-time totals. Charts and rankings below cover the {RANGE_LABEL[range]}; monthly charts always show the last 12 months.</p>

          <div className="grid gap-6 xl:grid-cols-5">
            <AdminPanel title="Conversion funnel" description={`Partner-referred, ${RANGE_LABEL[range]}`} icon={Filter} className="xl:col-span-2">
              {data ? <Funnel stages={data.funnel} /> : <Skeleton className="h-64 w-full rounded-xl" />}
            </AdminPanel>
            <AdminPanel title="Revenue trend" description="Partner-referred schools, per month" icon={TrendingUp} className="xl:col-span-3">
              {data ? (
                <TrendChart data={data.revenueTrend} series={[{ key: "revenue", label: "Revenue" }, { key: "commission", label: "Commission" }]} money caption="Partner revenue and commission per month" />
              ) : (
                <Skeleton className="h-[260px] w-full rounded-xl" />
              )}
            </AdminPanel>
          </div>

          <AdminPanel title="Monthly registrations" description="Sign-up requests from referral links vs schools actually created" icon={BarChart3}>
            {data ? (
              <MonthlyBars data={data.monthlyRegistrations} series={[{ key: "registrations", label: "Registrations" }, { key: "schools", label: "Schools created" }]} caption="Registrations and schools created per month" />
            ) : (
              <Skeleton className="h-[260px] w-full rounded-xl" />
            )}
          </AdminPanel>

          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <AdminPanel title="Top influencers" icon={Trophy} bodyClassName="p-0">
              <RankTable
                empty="No partner activity yet"
                rows={(data?.topInfluencers ?? []).map((r) => ({ key: r.id, name: <Link href={`/super-admin/partners/influencers/${r.id}`} className="hover:text-primary">{r.name}</Link>, sub: PLATFORM_LABELS[r.platform], schools: r.schools, paid: r.paid, revenue: r.revenue }))}
              />
            </AdminPanel>
            <AdminPanel title="Top campaigns" icon={Megaphone} bodyClassName="p-0">
              <RankTable empty="No campaign activity yet" rows={(data?.topCampaigns ?? []).map((r) => ({ key: r.id, name: r.name, schools: r.schools, paid: r.paid, revenue: r.revenue, extra: `${r.conversion}% conversion` }))} />
            </AdminPanel>
            <AdminPanel title="Top promo codes" icon={TicketPercent} bodyClassName="p-0" className="lg:col-span-2 xl:col-span-1">
              <RankTable empty="No code activity yet" rows={(data?.topPromoCodes ?? []).map((r) => ({ key: r.id, name: r.code, sub: `${r.clicks.toLocaleString("en-IN")} clicks`, schools: r.schools, paid: r.paid, revenue: r.revenue }))} />
            </AdminPanel>
          </div>
        </div>
      )}
    </div>
  );
}
