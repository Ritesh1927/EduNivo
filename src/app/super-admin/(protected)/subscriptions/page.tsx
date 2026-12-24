"use client";

import Link from "next/link";
import {
  AlertTriangle, ArrowRight, ArrowUpRight, BadgeIndianRupee, Bell, Building2, CalendarClock, Info, KeyRound, Layers, Package, Receipt, ShoppingCart, TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { saRequest } from "@/lib/superAdminApi";
import { timeAgo } from "@/lib/bugReports/client";
import { formatMoney } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, KpiCard, PRIMARY_CTA } from "@/components/super-admin/ui";
import { useSaData } from "@/components/partners/admin/kit";
import { RevenueBars } from "@/components/subscriptions/admin/LazyCharts";
import { BarList } from "@/components/subscriptions/admin/BarList";
import { OrderStatusPill, PayStatus, fmtDate } from "@/components/subscriptions/shared/status";
import type { NotificationRecord, OrderRecord, UpgradeRequestRecord } from "@/components/subscriptions/shared/types";
import type { RevenuePoint } from "@/components/subscriptions/admin/charts";

interface DashboardData {
  kpis: {
    schools: number; subscribed: number; unsubscribed: number; active: number; trial: number; expired: number; suspended: number; cancelled: number;
    mrr: number; arr: number; addonMrr: number; revenueThisMonth: number; revenueTotal: number; openOrders: number; toActivate: number;
    dueAmount: number; dueCount: number; overdueCount: number; activeLicenses: number; packages: number; features: number;
  };
  trend: RevenuePoint[];
  mix: { name: string; schools: number; mrr: number }[];
  expiring: { _id: string; schoolId: string; schoolName: string; packageName: string; renewalDate: string; negotiatedPrice: number; paymentStatus: string }[];
  recentOrders: Pick<OrderRecord, "_id" | "orderNo" | "schoolName" | "items" | "total" | "status" | "createdAt">[];
  feed: NotificationRecord[];
  unreadFeed: number;
  upgradeRequests?: UpgradeRequestRecord[];
  enforceFeatureAccess: boolean;
}

const compactMoney = (n: number) => `₹${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;

export default function SubscriptionDashboardPage() {
  const { data, error, loading, reload } = useSaData<DashboardData>("/superadmin/subscriptions/dashboard");
  const k = data?.kpis;

  const markRead = async () => {
    try {
      await saRequest("/superadmin/subscriptions/notifications", { method: "PATCH" });
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Subscription Management"
        description="Packages, negotiated pricing, add-on sales and licenses across every school."
        icon={Layers}
        actions={
          <>
            <Link href="/super-admin/subscriptions/packages" className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13.5px] font-semibold ring-1 ring-border transition-colors hover:bg-muted">
              <Package className="h-4 w-4" /> Packages
            </Link>
            <Link href="/super-admin/subscriptions/schools" className={`inline-flex h-10 items-center gap-2 px-4 text-[13.5px] ${PRIMARY_CTA}`}>
              <Building2 className="h-4 w-4" /> Assign a package
            </Link>
          </>
        }
      />

      {error && !data ? (
        <AdminPanel>
          <ErrorBlock message={error} onRetry={reload} />
        </AdminPanel>
      ) : (
        <>
          {data && !data.enforceFeatureAccess && (
            <div className="flex flex-col gap-3 rounded-2xl bg-info/8 p-4 ring-1 ring-info/25 sm:flex-row sm:items-center">
              <Info className="h-5 w-5 shrink-0 text-info" aria-hidden />
              <p className="flex-1 text-[13px] text-foreground/85">
                <b>Feature access isn&apos;t enforced yet.</b> Schools keep seeing every module while you set up packages and pricing. Turn on enforcement in Settings when you&apos;re ready.
              </p>
              <Link href="/super-admin/subscriptions/settings" className="inline-flex items-center gap-1 text-[13px] font-semibold text-info hover:underline">
                Open settings <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {!!data?.upgradeRequests?.length && (
            <AdminPanel title="Plan change requests" description="Schools asking to move to another package" icon={ArrowUpRight}>
              <ul className="divide-y divide-border/60">
                {data.upgradeRequests.map((r) => (
                  <li key={r._id}>
                    <Link href={`/super-admin/subscriptions/schools/${r.schoolId}`} className="flex flex-wrap items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold">{r.schoolName || "School"}</p>
                        <p className="truncate text-[12px] text-muted-foreground">
                          {r.fromPackageName ? `${r.fromPackageName} → ` : ""}{r.toPackageName} · {r.billingCycle}{r.message ? ` · “${r.message}”` : ""}
                        </p>
                      </div>
                      <span className="text-[12px] text-muted-foreground">{timeAgo(r.createdAt)}</span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </AdminPanel>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <KpiCard label="Monthly recurring revenue" value={k ? compactMoney(k.mrr) : "—"} icon={TrendingUp} tone="primary" loading={loading && !k} hint={k ? `ARR ${compactMoney(k.arr)} · add-ons ${compactMoney(k.addonMrr)}` : undefined} href="/super-admin/subscriptions/analytics" />
            <KpiCard label="Collected this month" value={k ? compactMoney(k.revenueThisMonth) : "—"} icon={BadgeIndianRupee} tone="success" loading={loading && !k} hint={k ? `${compactMoney(k.revenueTotal)} all time` : undefined} href="/super-admin/subscriptions/payments" />
            <KpiCard label="Active subscriptions" value={k?.active ?? "—"} icon={Building2} tone="info" loading={loading && !k} hint={k ? `${k.trial} trial · ${k.expired} expired · ${k.unsubscribed} without a plan` : undefined} href="/super-admin/subscriptions/schools" />
            <KpiCard label="Open add-on orders" value={k?.openOrders ?? "—"} icon={ShoppingCart} tone="warning" loading={loading && !k} hint={k ? (k.toActivate ? `${k.toActivate} paid, waiting to activate` : "None waiting to activate") : undefined} href="/super-admin/subscriptions/orders" />
            <KpiCard label="Invoices due" value={k ? compactMoney(k.dueAmount) : "—"} icon={Receipt} tone={k?.overdueCount ? "danger" : "accent"} loading={loading && !k} hint={k ? `${k.dueCount} due${k.overdueCount ? ` · ${k.overdueCount} overdue` : ""}` : undefined} href="/super-admin/subscriptions/invoices" />
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <AdminPanel title="Revenue collected" description="Last 6 months, by source (ex-refunds)" icon={TrendingUp} className="xl:col-span-2" bodyClassName="p-5">
              {data ? <RevenueBars data={data.trend} caption="Revenue collected per month, last 6 months" /> : <Skeleton className="h-[290px] w-full rounded-xl" />}
            </AdminPanel>
            <AdminPanel title="Plan mix" description="Running subscriptions by package" icon={Package} bodyClassName="p-5">
              {data ? (
                <BarList rows={data.mix.map((m) => ({ label: m.name, value: m.schools, hint: `· ${compactMoney(m.mrr)}/mo` }))} format={(v) => `${v} school${v === 1 ? "" : "s"}`} empty="No school is on a package yet." />
              ) : (
                <Skeleton className="h-40 w-full rounded-xl" />
              )}
            </AdminPanel>
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <AdminPanel title="Renewals in the next 30 days" icon={CalendarClock} actions={<Link href="/super-admin/subscriptions/schools?status=expiring" className="text-[12.5px] font-semibold text-primary hover:underline">View all</Link>}>
              {!data ? (
                <Skeleton className="m-5 h-40 rounded-xl" />
              ) : data.expiring.length === 0 ? (
                <EmptyBlock icon={CalendarClock} title="Nothing renewing soon" description="Renewals due in the next 30 days appear here." />
              ) : (
                <ul className="divide-y divide-border/60">
                  {data.expiring.map((s) => (
                    <li key={s._id}>
                      <Link href={`/super-admin/subscriptions/schools/${s.schoolId}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold">{s.schoolName}</p>
                          <p className="text-[12px] text-muted-foreground">{s.packageName} · {formatMoney(s.negotiatedPrice)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[12.5px] font-semibold tabular-nums">{fmtDate(s.renewalDate)}</p>
                          <PayStatus status={s.paymentStatus} className="mt-0.5" />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </AdminPanel>

            <AdminPanel title="Latest add-on orders" icon={ShoppingCart} actions={<Link href="/super-admin/subscriptions/orders" className="text-[12.5px] font-semibold text-primary hover:underline">All orders</Link>}>
              {!data ? (
                <Skeleton className="m-5 h-40 rounded-xl" />
              ) : data.recentOrders.length === 0 ? (
                <EmptyBlock icon={ShoppingCart} title="No orders yet" description="Add-on purchases from schools will show up here." />
              ) : (
                <ul className="divide-y divide-border/60">
                  {data.recentOrders.map((o) => (
                    <li key={o._id}>
                      <Link href={`/super-admin/subscriptions/orders?open=${o._id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold">{o.schoolName}</p>
                          <p className="truncate text-[12px] text-muted-foreground">
                            <span className="font-mono">{o.orderNo}</span> · {o.items.map((i) => i.name).join(", ")}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[13px] font-semibold tabular-nums">{formatMoney(o.total)}</p>
                          <OrderStatusPill status={o.status} className="mt-0.5" />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </AdminPanel>

            <AdminPanel
              title="Activity"
              icon={Bell}
              actions={data && data.unreadFeed > 0 ? <Button variant="ghost" size="sm" className="h-8 rounded-lg text-[12.5px]" onClick={markRead}>Mark {data.unreadFeed} read</Button> : undefined}
            >
              {!data ? (
                <Skeleton className="m-5 h-40 rounded-xl" />
              ) : data.feed.length === 0 ? (
                <EmptyBlock icon={Bell} title="All quiet" description="Orders, payments and activation alerts appear here." />
              ) : (
                <ul className="divide-y divide-border/60">
                  {data.feed.map((n) => {
                    const warn = /failed|mismatch|duplicate|cancelled/.test(n.type);
                    const body = (
                      <div className="flex gap-3 px-5 py-3">
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-muted-foreground/30" : warn ? "bg-destructive" : "bg-primary"}`} aria-hidden />
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold">
                            {warn && <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-destructive" aria-label="Needs attention" />}
                            {n.title}
                          </p>
                          {n.body && <p className="truncate text-[12px] text-muted-foreground">{n.body}</p>}
                          <p className="mt-0.5 text-[11.5px] text-muted-foreground">{timeAgo(n.createdAt)}</p>
                        </div>
                      </div>
                    );
                    return <li key={n._id}>{n.link ? <Link href={n.link} className="block transition-colors hover:bg-muted/50">{body}</Link> : body}</li>;
                  })}
                </ul>
              )}
            </AdminPanel>
          </div>

          {k && (
            <div className="grid gap-4 sm:grid-cols-3">
              <KpiCard label="Published packages" value={k.packages} icon={Package} tone="accent" href="/super-admin/subscriptions/packages" />
              <KpiCard label="Active catalog features" value={k.features} icon={Layers} tone="info" href="/super-admin/subscriptions/features" />
              <KpiCard label="Active add-on licenses" value={k.activeLicenses} icon={KeyRound} tone="success" href="/super-admin/subscriptions/licenses" />
            </div>
          )}
        </>
      )}
    </div>
  );
}
