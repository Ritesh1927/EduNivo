"use client";

import Link from "next/link";
import { toast } from "sonner";
import {
  Ban, Banknote, BellRing, CheckCircle2, CircleDollarSign, ClipboardList, Clock, Coins, Handshake, Inbox, IndianRupee, TicketPercent, TrendingUp, UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatDate, formatINR, saRequest } from "@/lib/superAdminApi";
import { timeAgo } from "@/lib/bugReports/client";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, KpiCard } from "@/components/super-admin/ui";
import { compactNumber, PartnerStatus, PLATFORM_LABELS, useSaData, usePagedList } from "@/components/partners/admin/kit";
import { TrendChart } from "@/components/partners/shared/LazyCharts";

interface Overview {
  summary: {
    applications: { total: number; pending: number; approved: number; rejected: number };
    influencers: { total: number; active: number; inactive: number };
    promoCodes: { total: number; active: number };
    revenue: number;
    partnerRevenue: number;
    commissionPaid: number;
    pendingCommission: number;
    payableCommission: number;
    openWithdrawals: { count: number; amount: number };
  };
  applications: { _id: string; applicationNo: string; fullName: string; primaryPlatform: string; followers: number; status: string; createdAt: string }[];
  registrations: { _id: string; schoolName: string; contactName: string; city: string; code: string; status: string; createdAt: string }[];
  withdrawals: { _id: string; requestNo: string; amount: number; status: string; createdAt: string; influencerId: { name: string } | null }[];
}

interface Notice {
  _id: string;
  title: string;
  body: string;
  link: string;
  createdAt: string;
  read: boolean;
}

// Super Admin > Partner Management > Dashboard
export default function PartnerDashboardPage() {
  const { data, error, loading, reload } = useSaData<Overview>("/superadmin/partners/overview");
  const trend = useSaData<{ revenueTrend: { label: string; revenue: number; commission: number }[] }>("/superadmin/partners/analytics?range=12m");
  const notices = usePagedList<Notice, { unread: number }>("/superadmin/partners/notifications", { limit: 8 });
  const s = data?.summary;
  const busy = loading && !data;

  const markAllRead = async () => {
    try {
      await saRequest("/superadmin/partners/notifications", { method: "PATCH" });
      notices.reload();
    } catch (err) {
      toast.error("Couldn't update notifications", { description: err instanceof Error ? err.message : undefined });
    }
  };

  return (
    <div>
      <AdminPageHeader
        title="Partner Management"
        description="Creators and influencers who bring schools to EduNivo."
        icon={Handshake}
        actions={
          <Button variant="outline" className="rounded-xl" nativeButton={false} render={<Link href="/super-admin/partners/applications?status=pending" />}>
            <ClipboardList /> Review applications
          </Button>
        }
      />

      {error && !data ? (
        <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiCard loading={busy} label="Applications" value={s?.applications.total ?? 0} icon={ClipboardList} hint={`${s?.applications.pending ?? 0} waiting for review`} href="/super-admin/partners/applications" />
            <KpiCard loading={busy} label="Approved" value={s?.applications.approved ?? 0} icon={CheckCircle2} tone="success" href="/super-admin/partners/applications?status=approved" />
            <KpiCard loading={busy} label="Pending" value={s?.applications.pending ?? 0} icon={Clock} tone="warning" href="/super-admin/partners/applications?status=pending" />
            <KpiCard loading={busy} label="Rejected" value={s?.applications.rejected ?? 0} icon={Ban} tone="danger" href="/super-admin/partners/applications?status=rejected" />
            <KpiCard loading={busy} label="Influencers" value={s?.influencers.total ?? 0} icon={UsersRound} tone="accent" hint={`${s?.influencers.active ?? 0} active · ${s?.influencers.inactive ?? 0} inactive`} href="/super-admin/partners/influencers" />
            <KpiCard loading={busy} label="Promo codes" value={s?.promoCodes.total ?? 0} icon={TicketPercent} tone="info" hint={`${s?.promoCodes.active ?? 0} usable now`} href="/super-admin/partners/promo-codes" />
            <KpiCard loading={busy} label="Revenue" value={formatINR(s?.revenue ?? 0)} icon={IndianRupee} tone="primary" hint="All schools, current licenses" />
            <KpiCard loading={busy} label="Partner revenue" value={formatINR(s?.partnerRevenue ?? 0)} icon={TrendingUp} tone="success" hint="Paid by partner-referred schools" href="/super-admin/partners/analytics" />
            <KpiCard loading={busy} label="Commission paid" value={formatINR(s?.commissionPaid ?? 0)} icon={CircleDollarSign} tone="accent" href="/super-admin/partners/commissions?status=paid" />
            <KpiCard loading={busy} label="Pending commission" value={formatINR(s?.pendingCommission ?? 0)} icon={Coins} tone="warning" hint={`${formatINR(s?.payableCommission ?? 0)} approved, unpaid`} href="/super-admin/partners/commissions?status=pending" />
            <KpiCard loading={busy} label="Open withdrawals" value={s?.openWithdrawals.count ?? 0} icon={Banknote} tone="coral" hint={formatINR(s?.openWithdrawals.amount ?? 0)} href="/super-admin/partners/withdrawals?status=pending" />
            <KpiCard loading={busy} label="Active influencers" value={s?.influencers.active ?? 0} icon={Handshake} tone="success" hint="Can sign in and earn" href="/super-admin/partners/influencers?status=active" />
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <AdminPanel title="Partner revenue" description="Last 12 months" icon={TrendingUp} className="xl:col-span-2">
              {trend.data ? (
                <TrendChart
                  data={trend.data.revenueTrend}
                  series={[{ key: "revenue", label: "Revenue from referred schools" }, { key: "commission", label: "Commission earned" }]}
                  money
                  caption="Partner revenue and commission per month"
                />
              ) : (
                <Skeleton className="h-[260px] w-full rounded-xl" />
              )}
            </AdminPanel>

            <AdminPanel
              title="Notifications"
              icon={BellRing}
              actions={notices.extra.unread ? <Button variant="ghost" size="sm" className="h-8 rounded-lg text-[12px]" onClick={markAllRead}>Mark all read</Button> : undefined}
              bodyClassName="p-0"
            >
              {notices.firstLoad ? (
                <div className="space-y-2 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}</div>
              ) : notices.rows.length === 0 ? (
                <EmptyBlock icon={BellRing} title="No alerts yet" description="New applications, withdrawal requests and expiring codes show up here." />
              ) : (
                <ul className="max-h-[320px] divide-y divide-border/60 overflow-y-auto">
                  {notices.rows.map((n) => (
                    <li key={n._id}>
                      <Link href={n.link || "/super-admin/partners"} className="flex gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                        <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-primary")} aria-hidden />
                        <span className="min-w-0">
                          <span className={cn("block text-[13px]", n.read ? "text-foreground/80" : "font-semibold text-foreground")}>{n.title}</span>
                          <span className="block truncate text-[12px] text-muted-foreground">{n.body ? `${n.body} · ` : ""}{timeAgo(n.createdAt)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </AdminPanel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <AdminPanel title="Waiting for review" icon={ClipboardList} bodyClassName="p-0" actions={<Link href="/super-admin/partners/applications" className="text-[12.5px] font-semibold text-primary hover:underline">View all</Link>}>
              {busy ? (
                <div className="space-y-2 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}</div>
              ) : !data?.applications.length ? (
                <EmptyBlock icon={CheckCircle2} title="All caught up" description="No applications are waiting." />
              ) : (
                <ul className="divide-y divide-border/60">
                  {data.applications.map((a) => (
                    <li key={a._id}>
                      <Link href={`/super-admin/partners/applications?open=${a._id}`} className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-semibold text-foreground">{a.fullName}</span>
                          <span className="block text-[12px] text-muted-foreground">{PLATFORM_LABELS[a.primaryPlatform]} · {compactNumber(a.followers)} followers · {timeAgo(a.createdAt)}</span>
                        </span>
                        <PartnerStatus status={a.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </AdminPanel>

            <AdminPanel title="Payout requests" icon={Banknote} bodyClassName="p-0" actions={<Link href="/super-admin/partners/withdrawals" className="text-[12.5px] font-semibold text-primary hover:underline">View all</Link>}>
              {busy ? (
                <div className="space-y-2 p-5">{[0, 1].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}</div>
              ) : !data?.withdrawals.length ? (
                <EmptyBlock icon={Banknote} title="No open requests" />
              ) : (
                <ul className="divide-y divide-border/60">
                  {data.withdrawals.map((w) => (
                    <li key={w._id}>
                      <Link href="/super-admin/partners/withdrawals" className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-semibold text-foreground">{w.influencerId?.name ?? "Partner"}</span>
                          <span className="block text-[12px] text-muted-foreground">{w.requestNo} · {formatDate(w.createdAt)}</span>
                        </span>
                        <span className="text-right">
                          <span className="block font-heading text-[14px] font-bold tabular-nums">{formatINR(w.amount)}</span>
                          <PartnerStatus status={w.status} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </AdminPanel>

            <AdminPanel title="School registrations" description="From the public sign-up page" icon={Inbox} bodyClassName="p-0" actions={<Link href="/super-admin/partners/registrations" className="text-[12.5px] font-semibold text-primary hover:underline">View all</Link>} className="lg:col-span-2 xl:col-span-1">
              {busy ? (
                <div className="space-y-2 p-5">{[0, 1].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}</div>
              ) : !data?.registrations.length ? (
                <EmptyBlock icon={Inbox} title="No registrations yet" description="Schools that sign up through a referral link appear here." />
              ) : (
                <ul className="divide-y divide-border/60">
                  {data.registrations.map((r) => (
                    <li key={r._id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-semibold text-foreground">{r.schoolName}</span>
                        <span className="block truncate text-[12px] text-muted-foreground">{r.city} · {r.code ? `ref ${r.code}` : "no referral"} · {timeAgo(r.createdAt)}</span>
                      </span>
                      <PartnerStatus status={r.status} />
                    </li>
                  ))}
                </ul>
              )}
            </AdminPanel>
          </div>
        </div>
      )}
    </div>
  );
}
