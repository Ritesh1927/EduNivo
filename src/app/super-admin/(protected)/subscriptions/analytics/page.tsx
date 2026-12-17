"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgePercent, CalendarClock, CreditCard, Package, PieChart, Puzzle, School, ShoppingCart, TrendingDown, TrendingUp, Users, Wallet } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PAYMENT_METHOD_LABELS, formatMoney, type PaymentMethod } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, ErrorBlock, KpiCard } from "@/components/super-admin/ui";
import { FilterTabs, useSaData } from "@/components/partners/admin/kit";
import { RevenueBars } from "@/components/subscriptions/admin/LazyCharts";
import { BarList } from "@/components/subscriptions/admin/BarList";
import type { RevenuePoint } from "@/components/subscriptions/admin/charts";

interface Analytics {
  months: number;
  mrr: number;
  arr: number;
  subMrr: number;
  addonMrr: number;
  arpa: number;
  collected: number;
  revenue: RevenuePoint[];
  mix: { name: string; schools: number; mrr: number }[];
  topAddons: { key: string; name: string; orders: number; revenue: number }[];
  methods: { method: string; amount: number; count: number }[];
  funnel: { placed: number; activated: number; cancelled: number; refunded: number; open: number };
  avgDiscount: number;
  totalDiscount: number;
  renewals: { d30: number; d60: number; d90: number };
  churned: number;
  newSubscriptions: number;
  activeLicenses: number;
  topSchools: { schoolId: string; name: string; amount: number }[];
}

type Range = "3" | "6" | "12" | "24";
const compact = (n: number) => `₹${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;

export default function SubscriptionAnalyticsPage() {
  const [range, setRange] = useState<Range>("12");
  const { data, error, reload } = useSaData<Analytics>(`/superadmin/subscriptions/analytics?months=${range}`);
  const d = data;
  const conversion = d && d.funnel.placed ? Math.round((d.funnel.activated / d.funnel.placed) * 100) : 0;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Subscription Analytics"
        description="Recurring revenue, plan mix, add-on performance, renewals and churn."
        icon={PieChart}
        actions={<FilterTabs label="Period" value={range} onChange={setRange} options={[{ value: "3", label: "3M" }, { value: "6", label: "6M" }, { value: "12", label: "12M" }, { value: "24", label: "24M" }]} />}
      />
      {error && !d ? (
        <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="MRR" value={d ? compact(d.mrr) : "—"} icon={TrendingUp} tone="primary" loading={!d} hint={d ? `${compact(d.subMrr)} plans · ${compact(d.addonMrr)} add-ons` : undefined} />
            <KpiCard label="ARR" value={d ? compact(d.arr) : "—"} icon={Wallet} tone="success" loading={!d} hint={d ? `ARPA ${formatMoney(d.arpa)}/mo` : undefined} />
            <KpiCard label={`Collected · ${range} months`} value={d ? compact(d.collected) : "—"} icon={CreditCard} tone="info" loading={!d} />
            <KpiCard label="Average negotiated discount" value={d ? `${d.avgDiscount}%` : "—"} icon={BadgePercent} tone="accent" loading={!d} hint={d ? `${compact(d.totalDiscount)} off list across schools` : undefined} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="New subscriptions" value={d?.newSubscriptions ?? "—"} icon={Users} tone="success" loading={!d} hint={`in ${range} months`} />
            <KpiCard label="Cancelled" value={d?.churned ?? "—"} icon={TrendingDown} tone="danger" loading={!d} hint={`in ${range} months`} />
            <KpiCard label="Renewals due" value={d ? d.renewals.d30 : "—"} icon={CalendarClock} tone="warning" loading={!d} hint={d ? `next 30 days · ${d.renewals.d60} in 60 · ${d.renewals.d90} in 90` : undefined} href="/super-admin/subscriptions/schools?status=expiring" />
            <KpiCard label="Add-on order conversion" value={d ? `${conversion}%` : "—"} icon={ShoppingCart} tone="coral" loading={!d} hint={d ? `${d.funnel.activated} of ${d.funnel.placed} orders activated` : undefined} />
          </div>

          <AdminPanel title="Revenue collected" description={`By month and source, last ${range} months`} icon={TrendingUp} bodyClassName="p-5">
            {d ? <RevenueBars data={d.revenue} caption={`Revenue collected per month, last ${range} months`} height={300} /> : <Skeleton className="h-[330px] w-full rounded-xl" />}
          </AdminPanel>

          <div className="grid gap-6 lg:grid-cols-2">
            <AdminPanel title="Plan mix" description="Running subscriptions by package (monthly value)" icon={Package} bodyClassName="p-5">
              {d ? <BarList rows={d.mix.map((m) => ({ label: m.name, value: m.mrr, hint: `· ${m.schools} school${m.schools === 1 ? "" : "s"}` }))} format={(v) => `${compact(v)}/mo`} empty="No running subscriptions yet." /> : <Skeleton className="h-40 rounded-xl" />}
            </AdminPanel>
            <AdminPanel title="Top add-ons" description="Activated add-on revenue in this period" icon={Puzzle} bodyClassName="p-5">
              {d ? <BarList rows={d.topAddons.map((a) => ({ label: a.name, value: a.revenue, hint: `· ${a.orders} sold` }))} format={compact} empty="No add-ons sold in this period." /> : <Skeleton className="h-40 rounded-xl" />}
            </AdminPanel>
            <AdminPanel title="Payment methods" description="Collected in this period" icon={CreditCard} bodyClassName="p-5">
              {d ? <BarList rows={d.methods.map((m) => ({ label: PAYMENT_METHOD_LABELS[m.method as PaymentMethod] ?? m.method, value: m.amount, hint: `· ${m.count}` }))} format={compact} empty="No payments in this period." /> : <Skeleton className="h-40 rounded-xl" />}
            </AdminPanel>
            <AdminPanel title="Add-on order outcomes" description="Orders placed in this period" icon={ShoppingCart} bodyClassName="p-5">
              {d ? (
                <BarList
                  rows={[
                    { label: "Activated", value: d.funnel.activated },
                    { label: "Still open", value: d.funnel.open },
                    { label: "Cancelled", value: d.funnel.cancelled },
                    { label: "Refunded", value: d.funnel.refunded },
                  ].filter((r) => r.value > 0)}
                  format={(v) => `${v} order${v === 1 ? "" : "s"}`}
                  empty="No orders in this period."
                />
              ) : (
                <Skeleton className="h-40 rounded-xl" />
              )}
            </AdminPanel>
          </div>

          <AdminPanel title="Top schools by spend" description={`Last ${range} months`} icon={School}>
            {!d ? (
              <Skeleton className="m-5 h-40 rounded-xl" />
            ) : d.topSchools.length === 0 ? (
              <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">No payments in this period.</p>
            ) : (
              <ol className="divide-y divide-border/60">
                {d.topSchools.map((s, i) => (
                  <li key={s.schoolId}>
                    <Link href={`/super-admin/subscriptions/schools/${s.schoolId}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-[12px] font-bold text-primary">{i + 1}</span>
                      <span className="flex-1 truncate text-[13.5px] font-semibold">{s.name}</span>
                      <span className="font-semibold tabular-nums">{formatMoney(s.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </AdminPanel>
        </>
      )}
    </div>
  );
}
