"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle, BadgeCheck, Bell, CalendarClock, Check, CheckCheck, CreditCard, Crown, KeyRound, Layers, Loader2, Lock, Package, ReceiptText, ShoppingCart, Sparkles, X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSaData } from "@/components/partners/admin/kit";
import { timeAgo } from "@/lib/bugReports/client";
import { schoolRequest } from "@/lib/subscriptions/client";
import { CYCLE_LABELS, formatMoney, groupByCategory, type CategoryRecord } from "@/lib/subscriptions/options";
import { FeatureIcon, categoryTint, packageTheme } from "@/components/subscriptions/shared/icons";
import { LicenseStatus, fmtDate } from "@/components/subscriptions/shared/status";
import { FeatureDetailDialog } from "@/components/subscriptions/school/FeatureDetailDialog";
import { InvoicesTable, OrdersTable, TransactionsTable } from "@/components/subscriptions/school/HistoryTables";
import { usePayInvoice } from "@/components/subscriptions/school/usePayInvoice";
import { cheapestPrice, type SchoolFeature, type SchoolOverview } from "@/components/subscriptions/school/types";
import { cn } from "@/lib/utils";

const TABS = ["features", "licenses", "invoices", "transactions", "orders", "updates"] as const;
type Tab = (typeof TABS)[number];

const STATUS_TEXT: Record<string, string> = { active: "Active", trial: "Trial", expired: "Expired", suspended: "Suspended", cancelled: "Cancelled" };
const PAY_TEXT: Record<string, string> = { paid: "Paid", pending: "Payment due", overdue: "Payment overdue", partial: "Part paid" };

export default function MySubscriptionPage() {
  const { user } = useAuth();
  if (user && user.role !== "schooladmin") {
    return (
      <div className="space-y-6">
        <PageHeader icon={Layers} title="My Subscription" subtitle="Your school's EduNivo plan" accent="slate" />
        <div className="card-premium p-8 text-center text-sm text-muted-foreground">Only the school admin can view and manage the subscription.</div>
      </div>
    );
  }
  return (
    <Suspense fallback={<LoadingState />}>
      <SubscriptionView />
    </Suspense>
  );
}

function LoadingState() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-72 rounded-xl" />
      <Skeleton className="h-56 rounded-3xl" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}

function SubscriptionView() {
  const router = useRouter();
  const params = useSearchParams();
  const tabParam = params.get("tab") as Tab | null;
  const tab: Tab = tabParam && TABS.includes(tabParam) ? tabParam : "features";
  const { data, error, loading, reload } = useSaData<SchoolOverview>("/subscription/overview", schoolRequest);
  const { pay, payingId } = usePayInvoice(reload);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [learn, setLearn] = useState<SchoolFeature | null>(null);
  const [now] = useState(() => Date.now());

  const setTab = (t: Tab) => router.replace(t === "features" ? "/dashboard/subscription" : `/dashboard/subscription?tab=${t}`, { scroll: false });

  if (!data) {
    if (error)
      return (
        <div className="space-y-6">
          <PageHeader icon={Layers} title="My Subscription" accent="primary" />
          <div className="card-premium flex flex-col items-center gap-3 p-10 text-center">
            <AlertTriangle className="h-6 w-6 text-destructive" aria-hidden />
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" className="rounded-xl" onClick={reload}>Try again</Button>
          </div>
        </div>
      );
    return <LoadingState />;
  }

  const cancelOrder = async (id: string) => {
    setCancelling(id);
    try {
      await schoolRequest(`/subscription/orders/${id}/cancel`, { method: "POST" });
      toast.success("Order cancelled.");
      reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not cancel the order.");
    } finally {
      setCancelling(null);
    }
  };

  const markRead = async () => {
    try {
      await schoolRequest("/subscription/notifications", { method: "PATCH" });
      reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update.");
    }
  };

  const features = data.features.filter((f) => f.state !== "unavailable");
  const includedCount = features.filter((f) => f.state === "included").length;
  const addonCount = features.filter((f) => f.state === "addon").length;
  const lockedCount = features.filter((f) => f.state === "locked").length;
  const due = data.dueInvoices.reduce((s, i) => s + i.total, 0);
  const activeLicenses = data.licenses.filter((l) => l.status === "active").length;
  const names = new Map(data.features.map((f) => [f.key, f.name]));

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Layers}
        title="My Subscription"
        subtitle={`${data.school.name} · plan, add-ons, invoices and payments`}
        accent="primary"
        actions={
          <>
            <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/subscription/plans" />} className="h-10 rounded-xl font-semibold">
              <Crown className="h-4 w-4" /> Compare plans
            </Button>
            {data.store.enabled && (
              <Button nativeButton={false} render={<Link href="/dashboard/subscription/store" />} className="h-10 rounded-xl bg-gradient-to-r from-primary to-accent font-semibold shadow-md shadow-primary/25">
                <ShoppingCart className="h-4 w-4" /> Add-on Store
              </Button>
            )}
          </>
        }
      />

      <PlanHero data={data} loading={loading} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={BadgeCheck} tint="bg-emerald-500/10 text-emerald-600 dark:text-emerald-300" label="Features in plan" value={String(includedCount)} />
        <Stat icon={Sparkles} tint="bg-violet-500/10 text-violet-600 dark:text-violet-300" label="Active add-ons" value={String(addonCount)} hint={activeLicenses ? `${activeLicenses} licence${activeLicenses === 1 ? "" : "s"}` : undefined} />
        <Stat icon={ReceiptText} tint={due > 0 ? "bg-amber-500/12 text-amber-700 dark:text-amber-300" : "bg-sky-500/10 text-sky-600 dark:text-sky-300"} label="Amount due" value={formatMoney(due)} hint={data.dueInvoices.length ? `${data.dueInvoices.length} invoice${data.dueInvoices.length === 1 ? "" : "s"}` : "All clear"} />
        <Stat icon={Lock} tint="bg-slate-500/10 text-slate-600 dark:text-slate-300" label="Available to add" value={String(lockedCount)} hint={lockedCount ? "Unlock from the store" : undefined} />
      </div>

      {data.dueInvoices.length > 0 && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-4 sm:p-5" aria-label="Invoices due">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4" aria-hidden /> {data.dueInvoices.length === 1 ? "An invoice is waiting for payment" : `${data.dueInvoices.length} invoices are waiting for payment`}
          </div>
          <ul className="mt-3 space-y-2">
            {data.dueInvoices.map((inv) => {
              const overdue = inv.dueDate && new Date(inv.dueDate).getTime() < now;
              return (
                <li key={inv._id} className="flex flex-col gap-3 rounded-xl bg-card px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link href={`/dashboard/subscription/invoices/${inv._id}`} className="font-semibold hover:underline">
                      {inv.invoiceNo}
                    </Link>
                    <p className={cn("text-xs", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
                      {inv.dueDate ? `${overdue ? "Was due" : "Due"} ${fmtDate(inv.dueDate)}` : `Issued ${fmtDate(inv.issuedAt)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-base font-bold tabular-nums">{formatMoney(inv.total, { decimals: true })}</span>
                    {data.store.online ? (
                      <Button size="sm" className="rounded-lg" disabled={!!payingId} onClick={() => pay(inv._id)}>
                        {payingId === inv._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />} Pay now
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">Pay by bank transfer</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {data.openOrders.length > 0 && (
        <section className="card-premium p-4 sm:p-5" aria-label="Orders awaiting payment">
          <h2 className="text-sm font-semibold">Orders awaiting payment</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {data.store.online
              ? "Payment wasn't completed for these orders. Pay now to switch them on, or cancel any you no longer need. If you already paid, they activate by themselves within a few minutes."
              : "Our team will share payment details and activate these once paid."}
          </p>
          <ul className="mt-3 divide-y divide-border/60">
            {data.openOrders.map((o) => (
              <li key={o._id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{o.orderNo}</p>
                  <p className="truncate text-xs text-muted-foreground">{o.items.map((i) => i.name).join(", ")} · {timeAgo(o.createdAt)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold tabular-nums">{formatMoney(o.total, { decimals: true })}</span>
                  {data.store.online && (
                    <Button size="sm" className="rounded-lg" disabled={!!payingId || cancelling === o._id} onClick={() => pay(o._id, "order")}>
                      {payingId === o._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />} Pay now
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="rounded-lg" disabled={cancelling === o._id || payingId === o._id} onClick={() => cancelOrder(o._id)}>
                    {cancelling === o._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />} Cancel
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="features"><Package /> Features</TabsTrigger>
          <TabsTrigger value="licenses"><KeyRound /> Licences</TabsTrigger>
          <TabsTrigger value="invoices"><ReceiptText /> Invoices</TabsTrigger>
          <TabsTrigger value="transactions"><CreditCard /> Payments</TabsTrigger>
          <TabsTrigger value="orders"><ShoppingCart /> Orders</TabsTrigger>
          <TabsTrigger value="updates">
            <Bell /> Updates
            {data.unread > 0 && <span className="ml-0.5 rounded-full bg-coral px-1.5 text-[10px] font-bold leading-4 text-white">{data.unread}</span>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="features" className="pt-2">
          <FeatureList features={features} categories={data.categories ?? []} storeEnabled={data.store.enabled} onLearn={setLearn} />
        </TabsContent>

        <TabsContent value="licenses" className="pt-2">
          <div className="card-premium overflow-hidden">
            {data.licenses.length === 0 ? (
              <p className="px-5 py-14 text-center text-sm text-muted-foreground">No add-on licences yet. Features you buy from the store appear here.</p>
            ) : (
              <ul className="divide-y divide-border/60">
                {data.licenses.map((l) => (
                  <li key={l._id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-semibold">{l.featureName}</p>
                      <p className="font-mono text-[11.5px] text-muted-foreground">{l.licenseNo}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                      <span>{CYCLE_LABELS[l.billingCycle] ?? l.billingCycle}</span>
                      <span>
                        {fmtDate(l.startDate)} → {l.endDate ? fmtDate(l.endDate) : "Lifetime"}
                      </span>
                      <LicenseStatus status={l.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent value="invoices" className="pt-2">
          <div className="card-premium overflow-hidden">
            <InvoicesTable onPay={(id) => (data.store.online ? pay(id) : toast.info("Online payment isn't available right now. Please pay by bank transfer."))} payingId={payingId} />
          </div>
        </TabsContent>

        <TabsContent value="transactions" className="pt-2">
          <div className="card-premium overflow-hidden">
            <TransactionsTable />
          </div>
        </TabsContent>

        <TabsContent value="orders" className="pt-2">
          <div className="card-premium overflow-hidden">
            <OrdersTable />
          </div>
        </TabsContent>

        <TabsContent value="updates" className="pt-2">
          <div className="card-premium overflow-hidden">
            <div className="flex items-center justify-between border-b border-border/60 px-5 py-3">
              <h2 className="text-sm font-semibold">Subscription updates</h2>
              {data.unread > 0 && (
                <Button size="sm" variant="ghost" className="rounded-lg" onClick={markRead}>
                  <CheckCheck className="h-4 w-4" /> Mark all read
                </Button>
              )}
            </div>
            {data.notifications.length === 0 ? (
              <p className="px-5 py-14 text-center text-sm text-muted-foreground">No updates yet.</p>
            ) : (
              <ul className="divide-y divide-border/60">
                {data.notifications.map((n) => (
                  <li key={n._id} className="flex gap-3 px-5 py-4">
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-border" : "bg-primary")} aria-hidden />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {n.title}
                        {!n.read && <span className="sr-only"> (unread)</span>}
                      </p>
                      {n.body && <p className="mt-0.5 text-[13px] text-muted-foreground">{n.body}</p>}
                      <p className="mt-1 text-[11.5px] text-muted-foreground">{timeAgo(n.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <FeatureDetailDialog feature={learn} names={names} categories={data.categories} onClose={() => setLearn(null)} storeEnabled={data.store.enabled} />
    </div>
  );
}

function Stat({ icon: Icon, tint, label, value, hint }: { icon: typeof Layers; tint: string; label: string; value: string; hint?: string }) {
  return (
    <div className="card-premium p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tint)}>
          <Icon className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          <p className="truncate text-xl font-bold tabular-nums">{value}</p>
        </div>
      </div>
      {hint && <p className="mt-2 truncate text-[11.5px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function PlanHero({ data, loading }: { data: SchoolOverview; loading: boolean }) {
  const [now] = useState(() => Date.now());
  const sub = data.subscription;
  if (!sub) {
    return (
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-accent p-6 text-white sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" aria-hidden />
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/70">Current plan</p>
        <h2 className="mt-2 text-2xl font-bold sm:text-3xl">No package assigned yet</h2>
        <p className="mt-2 max-w-xl text-sm text-white/80">
          Your school is using EduNivo on its existing licence. Once the EduNivo team assigns a package, your plan, renewal date and invoices show up here.
        </p>
      </section>
    );
  }
  const theme = packageTheme(data.package?.color);
  const start = new Date(sub.startDate).getTime();
  const end = new Date(sub.renewalDate).getTime();
  const elapsed = end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 1;
  const days = sub.daysLeft;
  const status = sub.effectiveStatus;
  const warn = status === "expired" || status === "suspended" || (days != null && days <= 15);
  return (
    <section className={cn("relative overflow-hidden rounded-3xl bg-gradient-to-br p-6 text-white shadow-lg sm:p-8", theme.gradient, loading && "opacity-90")} style={theme.style}>
      <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/12 blur-2xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-black/10 blur-3xl" aria-hidden />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/70">Current plan</p>
          <h2 className="mt-1.5 text-3xl font-bold tracking-tight sm:text-4xl">{sub.packageName}</h2>
          {data.package?.tagline && <p className="mt-1 text-sm text-white/80">{data.package.tagline}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <HeroPill>{STATUS_TEXT[status] ?? status}</HeroPill>
            <HeroPill>{PAY_TEXT[sub.paymentStatus] ?? sub.paymentStatus}</HeroPill>
            <HeroPill>{CYCLE_LABELS[sub.billingCycle] ?? sub.billingCycle} billing</HeroPill>
            {sub.autoRenew && <HeroPill>Auto-renews</HeroPill>}
          </div>
        </div>
        <div className="shrink-0 rounded-2xl bg-white/12 px-5 py-4 backdrop-blur-sm lg:text-right">
          <p className="text-xs font-medium text-white/70">Your price</p>
          <p className="text-3xl font-bold tabular-nums">{formatMoney(sub.negotiatedPrice)}</p>
          <p className="text-xs text-white/75">for {sub.months} month{sub.months === 1 ? "" : "s"} · excl. GST</p>
          {sub.discountAmount > 0 && (
            <p className="mt-2 text-xs font-semibold">
              <span className="mr-1.5 text-white/60 line-through">{formatMoney(sub.originalPrice)}</span>
              You save {formatMoney(sub.discountAmount)}
              {sub.discountPercent > 0 && ` (${sub.discountPercent}%)`}
            </p>
          )}
        </div>
      </div>
      <div className="relative mt-7 grid gap-4 sm:grid-cols-3">
        <HeroFact icon={Check} label="Started" value={fmtDate(sub.startDate)} />
        <HeroFact icon={CalendarClock} label="Renews on" value={fmtDate(sub.renewalDate)} />
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium text-white/70">
            {warn ? <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> : <CalendarClock className="h-3.5 w-3.5" aria-hidden />} Remaining
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {days == null ? "—" : days > 0 ? `${days} day${days === 1 ? "" : "s"}` : status === "expired" ? "Expired" : "Renews today"}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Subscription period used" aria-valuenow={Math.round(elapsed * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className={cn("h-full rounded-full", warn ? "bg-amber-300" : "bg-white")} style={{ width: `${Math.round(elapsed * 100)}%` }} />
          </div>
        </div>
      </div>
    </section>
  );
}

function HeroPill({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-inset ring-white/20">{children}</span>;
}

function HeroFact({ icon: Icon, label, value }: { icon: typeof Check; label: string; value: string }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs font-medium text-white/70">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
      </p>
      <p className="mt-0.5 text-lg font-bold">{value}</p>
    </div>
  );
}

const FILTERS = [
  { value: "all", label: "All" },
  { value: "included", label: "In my plan" },
  { value: "addon", label: "Add-ons" },
  { value: "locked", label: "Locked" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

function FeatureList({ features, categories, storeEnabled, onLearn }: { features: SchoolFeature[]; categories: CategoryRecord[]; storeEnabled: boolean; onLearn: (f: SchoolFeature) => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const groups = useMemo(() => {
    const shown = features.filter((f) => filter === "all" || f.state === filter || (filter === "locked" && f.state === "coming_soon"));
    return groupByCategory(shown, categories);
  }, [features, filter, categories]);
  const count = (v: Filter) => (v === "all" ? features.length : features.filter((f) => f.state === v || (v === "locked" && f.state === "coming_soon")).length);

  return (
    <div className="space-y-5">
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Filter features">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            aria-pressed={filter === f.value}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1 ring-inset transition-colors",
              filter === f.value ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-muted-foreground ring-border hover:text-foreground",
            )}
          >
            {f.label} <span className="ml-1 tabular-nums opacity-70">{count(f.value)}</span>
          </button>
        ))}
      </div>
      {groups.length === 0 && <p className="card-premium px-5 py-14 text-center text-sm text-muted-foreground">Nothing here.</p>}
      {groups.map((g) => (
        <section key={g.key}>
          <h3 className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{g.name}</h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.items.map((f) => (
              <FeatureCard key={f.key} f={f} categories={categories} storeEnabled={storeEnabled} onLearn={() => onLearn(f)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function FeatureCard({ f, categories, storeEnabled, onLearn }: { f: SchoolFeature; categories: CategoryRecord[]; storeEnabled: boolean; onLearn: () => void }) {
  const locked = f.state === "locked";
  const from = cheapestPrice(f);
  return (
    <article className={cn("card-premium flex flex-col p-4", locked && "bg-muted/30")}>
      <div className="flex items-start gap-3">
        <span className={cn("relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", locked || f.state === "coming_soon" ? "bg-muted text-muted-foreground" : categoryTint(f.category, categories))}>
          <FeatureIcon name={f.icon} className="h-[18px] w-[18px]" />
          {locked && (
            <span className="absolute -bottom-1 -right-1 text-[13px] leading-none" aria-hidden>
              🔒
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className={cn("font-semibold leading-tight", locked && "text-foreground/80")}>{f.name}</h4>
            <StateBadge f={f} />
          </div>
          <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">{f.description}</p>
        </div>
      </div>
      {f.state === "addon" && f.license && (
        <p className="mt-3 text-xs text-muted-foreground">
          {f.license.endDate ? `Active until ${fmtDate(f.license.endDate)}` : "Lifetime licence"} · <span className="font-mono">{f.license.licenseNo}</span>
        </p>
      )}
      {(locked || f.renewable) && (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
          <p className="text-sm">
            {from ? (
              <>
                <span className="text-xs text-muted-foreground">from </span>
                <span className="font-bold tabular-nums">{formatMoney(from.amount)}</span> <span className="text-xs text-muted-foreground">{from.suffix}</span>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">Contact us for pricing</span>
            )}
          </p>
          <div className="flex gap-1.5">
            <Button size="sm" variant="ghost" className="rounded-lg" onClick={onLearn}>
              Learn more
            </Button>
            {storeEnabled && from && (
              <Button size="sm" nativeButton={false} render={<Link href={`/dashboard/subscription/store?add=${f.key}`} />} className="rounded-lg">
                {f.renewable ? "Renew" : "Add to plan"}
              </Button>
            )}
          </div>
        </div>
      )}
      {!locked && !f.renewable && f.state !== "coming_soon" && (
        <button type="button" onClick={onLearn} className="mt-3 self-start text-xs font-medium text-primary hover:underline">
          Learn more
        </button>
      )}
    </article>
  );
}

function StateBadge({ f }: { f: SchoolFeature }) {
  const map: Record<string, [string, string]> = {
    included: ["Included", "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300"],
    addon: ["Add-on", "bg-violet-500/10 text-violet-700 ring-violet-500/25 dark:text-violet-300"],
    locked: ["Locked", "bg-muted text-muted-foreground ring-border"],
    coming_soon: ["Coming soon", "bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300"],
  };
  const [label, cls] = map[f.state] ?? [f.state, "bg-muted text-muted-foreground ring-border"];
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset", cls)}>{label}</span>;
}
