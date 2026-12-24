"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowUpRight, Ban, BadgeIndianRupee, CalendarClock, CheckCircle2, Eye, History, KeyRound, Layers, Lock, MoreHorizontal, Package, PauseCircle, PlayCircle,
  Puzzle, Receipt, RotateCw, School, ShoppingCart, Sparkles, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { CYCLE_LABELS, PAYMENT_METHOD_LABELS, categoryName, formatMoney, type PaymentMethod } from "@/lib/subscriptions/options";
import { AdminPanel, EmptyBlock, ErrorBlock, KpiCard, Meter, PRIMARY_CTA, SURFACE, StatusPill } from "@/components/super-admin/ui";
import { FilterTabs, useSaData } from "@/components/partners/admin/kit";
import { FeatureIcon } from "@/components/subscriptions/shared/icons";
import { InvoiceStatus, LicenseStatus, OrderStatusPill, PayStatus, SubStatus, fmtDate } from "@/components/subscriptions/shared/status";
import type { InvoiceRecord, LicenseRecord, OrderRecord, PaymentRecord, SubscriptionRecord, UpgradeRequestRecord } from "@/components/subscriptions/shared/types";
import { AssignDialog, ExtraFeaturesDialog, GrantLicenseDialog, RenewDialog } from "@/components/subscriptions/admin/SchoolDialogs";
import { ExtendLicenseDialog, ReasonDialog, RecordPaymentDialog } from "@/components/subscriptions/admin/ActionDialogs";

interface Detail {
  school: { schoolId: string; name: string; code: string; adminName: string; email: string; phone: string; address: string; isActive: boolean; joinedAt: string | null; legacyPlan: { planName: string; status: string } | null };
  subscription: SubscriptionRecord | null;
  featureKeys: string[];
  addonKeys: string[];
  licenses: LicenseRecord[];
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  orders: OrderRecord[];
  timeline: { _id: string; action: string; summary: string; byName: string; byRole: string; createdAt: string }[];
  packagePricing: { _id: string; packageId: { _id: string; name: string } | null; monthlyPrice: number; yearlyPrice: number; validUntil: string | null; notes: string }[];
  featurePricing: { _id: string; featureKey: string; monthlyPrice: number; yearlyPrice: number; validUntil: string | null; notes: string }[];
  catalog: { key: string; name: string; category: string; icon: string; isCore: boolean; status: string }[];
  categories: { key: string; name: string }[];
  upgradeRequests: UpgradeRequestRecord[];
  enforceFeatureAccess: boolean;
  totals: { spend: number; payments: number; dueAmount: number; dueCount: number };
}

type Tab = "features" | "licenses" | "invoices" | "payments" | "orders" | "history" | "pricing";

export default function SchoolSubscriptionDetailPage({ params }: { params: Promise<{ schoolId: string }> }) {
  const { schoolId } = use(params);
  const { data, error, reload } = useSaData<Detail>(`/superadmin/subscriptions/schools/${schoolId}`);
  const [tab, setTab] = useState<Tab>("features");
  const [dialog, setDialog] = useState<null | "assign" | "renew" | "extra" | "grant" | "suspend" | "cancel">(null);
  const [payInvoice, setPayInvoice] = useState<InvoiceRecord | null>(null);
  const [voiding, setVoiding] = useState<InvoiceRecord | null>(null);
  const [revoking, setRevoking] = useState<LicenseRecord | null>(null);
  const [extending, setExtending] = useState<LicenseRecord | null>(null);

  if (error && !data) return <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel>;
  if (!data) return <div className="space-y-5"><Skeleton className="h-12 w-80 rounded-xl" /><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></div>;

  const { school, subscription: sub } = data;
  const catalogBy = new Map(data.catalog.map((c) => [c.key, c]));
  const run = async (body: Record<string, unknown>, path = `/superadmin/subscriptions/schools/${schoolId}`, method = "PATCH") => {
    try {
      const res = await saRequest(path, { method, body });
      toast.success(res.message || "Saved.");
      reload();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
      return false;
    }
  };

  const termDays = sub ? Math.max(1, Math.round((new Date(sub.renewalDate).getTime() - new Date(sub.startDate).getTime()) / 86_400_000)) : 1;
  const usedDays = sub ? Math.min(termDays, Math.max(0, termDays - (sub.daysLeft ?? 0))) : 0;
  const activeAddons = data.licenses.filter((l) => l.status === "active");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/super-admin/subscriptions/schools" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-border hover:bg-muted" aria-label="Back to school subscriptions">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-accent text-white shadow-lg shadow-primary/25"><School className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-[22px] font-bold tracking-tight">{school.name || "School"}</h1>
            <p className="truncate text-[13px] text-muted-foreground">{[school.code, school.adminName, school.email].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {sub && sub.status !== "cancelled" && (
            <Button variant="outline" className="h-10 rounded-xl" onClick={() => setDialog("renew")}><RotateCw className="h-4 w-4" /> Renew</Button>
          )}
          <Button className={cn("h-10 px-4", PRIMARY_CTA)} onClick={() => setDialog("assign")}><Package className="h-4 w-4" /> {sub ? "Change plan" : "Assign package"}</Button>
          {sub && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="h-10 w-10 rounded-xl" aria-label="More actions" />}>
                <MoreHorizontal className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Subscription</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => setDialog("extra")}><Puzzle /> Extra features</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setDialog("grant")}><KeyRound /> Grant a license</DropdownMenuItem>
                  {sub.status === "suspended" || sub.status === "cancelled" ? (
                    <DropdownMenuItem onClick={() => run({ action: "status", status: "active" })}><PlayCircle /> Reactivate</DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onClick={() => setDialog("suspend")}><PauseCircle /> Suspend</DropdownMenuItem>
                  )}
                  {sub.paymentStatus !== "paid" && <DropdownMenuItem onClick={() => run({ action: "payment_status", paymentStatus: "paid" })}><CheckCircle2 /> Mark payment settled</DropdownMenuItem>}
                </DropdownMenuGroup>
                {sub.status !== "cancelled" && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setDialog("cancel")}><Ban /> Cancel subscription</DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {(data.upgradeRequests ?? []).filter((r) => r.status === "open").map((r) => (
        <div key={r._id} className="flex flex-col gap-3 rounded-2xl bg-primary/[0.06] p-4 ring-1 ring-primary/25 sm:flex-row sm:items-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white"><ArrowUpRight className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1 text-[13px]">
            <p className="font-semibold">
              {r.requestedByName || "The school admin"} asked to move {r.fromPackageName ? `from ${r.fromPackageName} ` : ""}to {r.toPackageName} ({r.billingCycle})
            </p>
            <p className="text-muted-foreground">{fmtDate(r.createdAt)}{r.message ? ` · “${r.message}”` : ""}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button className={cn("h-9 px-3", PRIMARY_CTA)} onClick={() => setDialog("assign")}><Package className="h-4 w-4" /> Change plan</Button>
            <Button variant="outline" className="h-9 rounded-xl" onClick={() => run({ status: "done" }, `/superadmin/subscriptions/upgrade-requests/${r._id}`)}><CheckCircle2 className="h-4 w-4" /> Mark done</Button>
            <Button variant="ghost" className="h-9 rounded-xl" onClick={() => run({ status: "declined" }, `/superadmin/subscriptions/upgrade-requests/${r._id}`)}>Decline</Button>
          </div>
        </div>
      ))}

      {!sub ? (
        <AdminPanel>
          <EmptyBlock
            icon={Layers}
            title="No package yet"
            description={`Assign a package at a price you agreed with ${school.name}.${school.legacyPlan ? ` Their legacy license (${school.legacyPlan.planName || "no plan"}, ${school.legacyPlan.status}) is unaffected.` : ""}`}
            action={<Button className={cn("h-10 px-4", PRIMARY_CTA)} onClick={() => setDialog("assign")}><Package className="h-4 w-4" /> Assign package</Button>}
          />
        </AdminPanel>
      ) : (
        <section className={cn(SURFACE, "overflow-hidden")}>
          <div className="grid lg:grid-cols-[1.2fr_1fr]">
            <div className={"relative bg-gradient-to-br from-primary to-accent p-6 text-white"}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase">Current plan</span>
                <SubStatus status={sub.effectiveStatus} className="bg-white/90" />
                <PayStatus status={sub.paymentStatus} className="bg-white/90" />
              </div>
              <p className="mt-3 font-heading text-[30px] font-extrabold tracking-tight">{sub.packageName}</p>
              <p className="mt-2 font-heading text-[26px] leading-none font-extrabold tabular-nums">
                {formatMoney(sub.negotiatedPrice)}
                <span className="ml-1.5 text-[13px] font-medium text-white/80">/ {CYCLE_LABELS[sub.billingCycle]?.toLowerCase() ?? `${sub.months} months`} · {sub.months} mo</span>
              </p>
              {sub.discountAmount > 0 && (
                <p className="mt-2 text-[13px] text-white/85">
                  List <s>{formatMoney(sub.originalPrice)}</s> · special price saves {formatMoney(sub.discountAmount)} ({sub.discountPercent}%)
                </p>
              )}
              {sub.notes && <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-[12.5px] text-white/90">{sub.notes}</p>}
            </div>
            <div className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-4 text-[13px]">
                <div><p className="text-muted-foreground">Started</p><p className="font-semibold">{fmtDate(sub.startDate)}</p></div>
                <div><p className="text-muted-foreground">Renews</p><p className="font-semibold">{fmtDate(sub.renewalDate)}</p></div>
                <div><p className="text-muted-foreground">Per month</p><p className="font-semibold tabular-nums">{formatMoney(sub.negotiatedPrice / Math.max(1, sub.months))}</p></div>
                <div><p className="text-muted-foreground">Assigned by</p><p className="font-semibold">{sub.assignedByName || "—"}</p></div>
              </div>
              <div>
                <div className="mb-1.5 flex justify-between text-[12.5px]">
                  <span className="font-medium">{sub.daysLeft != null && sub.daysLeft >= 0 ? `${sub.daysLeft} days left` : `Ended ${Math.abs(sub.daysLeft ?? 0)} days ago`}</span>
                  <span className="text-muted-foreground">{usedDays} / {termDays} days</span>
                </div>
                <Meter value={usedDays} max={termDays} />
              </div>
              {!data.enforceFeatureAccess && (
                <p className="flex items-start gap-1.5 rounded-xl bg-info/8 p-2.5 text-[12px] text-foreground/80 ring-1 ring-info/20">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info" /> Feature access isn&apos;t enforced yet, so this school still sees every module.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total spend" value={formatMoney(data.totals.spend)} icon={Wallet} tone="success" hint={`${data.totals.payments} payment${data.totals.payments === 1 ? "" : "s"}`} />
        <KpiCard label="Amount due" value={formatMoney(data.totals.dueAmount)} icon={Receipt} tone={data.totals.dueCount ? "warning" : "info"} hint={`${data.totals.dueCount} invoice${data.totals.dueCount === 1 ? "" : "s"} due`} />
        <KpiCard label="Active add-ons" value={activeAddons.length} icon={KeyRound} tone="accent" />
        <KpiCard label="Features enabled" value={data.featureKeys.length} icon={Sparkles} tone="primary" hint={`of ${data.catalog.length} in the catalog`} />
      </div>

      <AdminPanel>
        <div className="border-b border-border/60 p-3">
          <FilterTabs
            label="School subscription sections"
            value={tab}
            onChange={setTab}
            options={[
              { value: "features", label: "Features", count: data.featureKeys.length },
              { value: "licenses", label: "Licenses", count: data.licenses.length },
              { value: "invoices", label: "Invoices", count: data.invoices.length },
              { value: "payments", label: "Transactions", count: data.payments.length },
              { value: "orders", label: "Orders", count: data.orders.length },
              { value: "history", label: "History", count: data.timeline.length },
              { value: "pricing", label: "Special pricing", count: data.packagePricing.length + data.featurePricing.length },
            ]}
          />
        </div>

        {tab === "features" && (
          <div className="grid gap-2 p-5 sm:grid-cols-2 xl:grid-cols-3">
            {data.catalog.map((f) => {
              const inPlan = sub?.featureKeys.includes(f.key) || f.isCore;
              const extra = sub?.extraFeatureKeys.includes(f.key);
              const addon = data.addonKeys.includes(f.key);
              const on = inPlan || extra || addon;
              return (
                <div key={f.key} className={cn("flex items-center gap-3 rounded-xl p-3 ring-1", on ? "ring-border" : "bg-muted/40 ring-transparent")}>
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", on ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                    {on ? <FeatureIcon name={f.icon} /> : <Lock className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate text-[13px] font-semibold", !on && "text-muted-foreground")}>{f.name}</p>
                    <p className="text-[11.5px] text-muted-foreground">{categoryName(f.category, data.categories ?? [])}</p>
                  </div>
                  {inPlan ? <StatusPill label="In plan" tone="success" /> : extra ? <StatusPill label="Extra" tone="progress" /> : addon ? <StatusPill label="Add-on" tone="info" /> : <StatusPill label="Locked" tone="neutral" />}
                </div>
              );
            })}
          </div>
        )}

        {tab === "licenses" && (
          <ListOrEmpty empty={data.licenses.length === 0} icon={KeyRound} title="No licenses yet" description="Add-ons the school buys, and licenses you grant, appear here.">
            {data.licenses.map((l) => (
              <Row key={l._id} icon={<FeatureIcon name={catalogBy.get(l.featureKey)?.icon ?? "Sparkles"} />} title={l.featureName} sub={<><span className="font-mono">{l.licenseNo}</span> · {l.source === "manual" ? `Granted by ${l.createdByName}` : `${CYCLE_LABELS[l.billingCycle] ?? l.billingCycle} · ${formatMoney(l.price)}`}{l.invoiceNo ? ` · ${l.invoiceNo}` : ""}</>}>
                <div className="text-right text-[12px] text-muted-foreground">{fmtDate(l.startDate)} → {l.endDate ? fmtDate(l.endDate) : "no end"}</div>
                <LicenseStatus status={l.status} />
                {(l.status === "active" || l.status === "expired") && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" className="h-8 rounded-lg" onClick={() => setExtending(l)}>Extend</Button>
                    {l.status === "active" && <Button variant="ghost" size="sm" className="h-8 rounded-lg text-destructive hover:text-destructive" onClick={() => setRevoking(l)}>Revoke</Button>}
                  </div>
                )}
              </Row>
            ))}
          </ListOrEmpty>
        )}

        {tab === "invoices" && (
          <ListOrEmpty empty={data.invoices.length === 0} icon={Receipt} title="No invoices yet" description="Invoices are created when you assign or renew a plan, and when the school buys add-ons.">
            {data.invoices.map((inv) => (
              <Row key={inv._id} icon={<Receipt className="h-4 w-4" />} title={<span className="font-mono">{inv.invoiceNo}</span>} sub={<>{inv.lines.map((l) => l.description).join(", ")} · issued {fmtDate(inv.issuedAt)}{inv.status === "due" && inv.dueDate ? ` · due ${fmtDate(inv.dueDate)}` : ""}</>}>
                <p className="font-semibold tabular-nums">{formatMoney(inv.total, { decimals: true })}</p>
                <InvoiceStatus status={inv.status} dueDate={inv.dueDate} />
                <div className="flex gap-1">
                  <Link href={`/super-admin/subscriptions/invoices/${inv._id}`} className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-medium hover:bg-muted" aria-label={`View invoice ${inv.invoiceNo}`}><Eye className="h-3.5 w-3.5" /> View</Link>
                  {inv.status === "due" && (
                    <>
                      <Button variant="ghost" size="sm" className="h-8 rounded-lg" onClick={() => setPayInvoice(inv)}>Mark paid</Button>
                      <Button variant="ghost" size="sm" className="h-8 rounded-lg text-destructive hover:text-destructive" onClick={() => setVoiding(inv)}>Void</Button>
                    </>
                  )}
                </div>
              </Row>
            ))}
          </ListOrEmpty>
        )}

        {tab === "payments" && (
          <ListOrEmpty empty={data.payments.length === 0} icon={BadgeIndianRupee} title="No transactions yet" description="Online and recorded payments appear here.">
            {data.payments.map((p) => (
              <Row key={p._id} icon={<BadgeIndianRupee className="h-4 w-4" />} title={<span className="font-mono">{p.txnNo}</span>} sub={<>{PAYMENT_METHOD_LABELS[p.method as PaymentMethod] ?? p.method} · {p.reference || p.gatewayPaymentId || "—"} · {fmtDate(p.paidAt, true)}{p.invoiceNo ? ` · ${p.invoiceNo}` : ""}</>}>
                <p className="font-semibold tabular-nums">{formatMoney(p.amount, { decimals: true })}</p>
                <StatusPill label={p.status === "refunded" ? "Refunded" : "Captured"} tone={p.status === "refunded" ? "danger" : "success"} />
              </Row>
            ))}
          </ListOrEmpty>
        )}

        {tab === "orders" && (
          <ListOrEmpty empty={data.orders.length === 0} icon={ShoppingCart} title="No orders yet" description="Add-on purchases this school makes appear here.">
            {data.orders.map((o) => (
              <Row key={o._id} icon={<ShoppingCart className="h-4 w-4" />} title={<span className="font-mono">{o.orderNo}</span>} sub={<>{o.items.map((i) => i.name).join(", ")} · {fmtDate(o.createdAt, true)}</>}>
                <p className="font-semibold tabular-nums">{formatMoney(o.total, { decimals: true })}</p>
                <OrderStatusPill status={o.status} />
                <Link href={`/super-admin/subscriptions/orders?open=${o._id}`} className="inline-flex h-8 items-center rounded-lg px-2.5 text-[12.5px] font-medium hover:bg-muted" aria-label={`Open order ${o.orderNo}`}>Open</Link>
              </Row>
            ))}
          </ListOrEmpty>
        )}

        {tab === "history" && (
          data.timeline.length === 0 ? (
            <EmptyBlock icon={History} title="No history yet" description="Every plan change, renewal, payment and license appears here." />
          ) : (
            <ol className="relative space-y-0 px-5 py-4">
              {data.timeline.map((h, i) => (
                <li key={h._id} className="relative flex gap-3 pb-5">
                  {i < data.timeline.length - 1 && <span className="absolute top-6 left-[11px] h-full w-px bg-border" aria-hidden />}
                  <span className="relative mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary ring-4 ring-card"><CalendarClock className="h-3 w-3" /></span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium">{h.summary}</p>
                    <p className="text-[11.5px] text-muted-foreground">{fmtDate(h.createdAt, true)} · {h.byName || (h.byRole === "system" ? "System" : "—")}</p>
                  </div>
                </li>
              ))}
            </ol>
          )
        )}

        {tab === "pricing" && (
          <div className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-muted-foreground">Prices agreed with this school. They prefill the plan dialog and replace list prices in their Add-on Store.</p>
              <Link href={`/super-admin/subscriptions/pricing?school=${schoolId}&name=${encodeURIComponent(school.name)}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-primary ring-1 ring-primary/25 hover:bg-primary/5">
                <BadgeIndianRupee className="h-4 w-4" /> Manage special pricing
              </Link>
            </div>
            {data.packagePricing.length + data.featurePricing.length === 0 ? (
              <EmptyBlock icon={BadgeIndianRupee} title="List prices apply" description="No special pricing set for this school." />
            ) : (
              <ul className="divide-y divide-border/60 rounded-xl ring-1 ring-border/60">
                {data.packagePricing.map((p) => (
                  <li key={p._id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
                    <Package className="h-4 w-4 text-primary" />
                    <span className="flex-1 font-semibold">{p.packageId?.name ?? "Package"} <span className="font-normal text-muted-foreground">package</span></span>
                    <span className="tabular-nums">{formatMoney(p.monthlyPrice)}/mo · {formatMoney(p.yearlyPrice)}/yr</span>
                    {p.validUntil && <span className="text-[12px] text-muted-foreground">until {fmtDate(p.validUntil)}</span>}
                  </li>
                ))}
                {data.featurePricing.map((p) => (
                  <li key={p._id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
                    <FeatureIcon name={catalogBy.get(p.featureKey)?.icon ?? "Sparkles"} className="text-primary" />
                    <span className="flex-1 font-semibold">{catalogBy.get(p.featureKey)?.name ?? p.featureKey} <span className="font-normal text-muted-foreground">add-on</span></span>
                    <span className="tabular-nums">{formatMoney(p.monthlyPrice)}/mo · {formatMoney(p.yearlyPrice)}/yr</span>
                    {p.validUntil && <span className="text-[12px] text-muted-foreground">until {fmtDate(p.validUntil)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </AdminPanel>

      {dialog === "assign" && <AssignDialog open onOpenChange={(o) => !o && setDialog(null)} schoolId={schoolId} schoolName={school.name} current={sub} onDone={reload} />}
      {dialog === "renew" && sub && <RenewDialog open onOpenChange={(o) => !o && setDialog(null)} sub={sub} onDone={reload} />}
      {dialog === "extra" && sub && <ExtraFeaturesDialog open onOpenChange={(o) => !o && setDialog(null)} sub={sub} catalog={data.catalog} categories={data.categories} onDone={reload} />}
      {dialog === "grant" && <GrantLicenseDialog open onOpenChange={(o) => !o && setDialog(null)} schoolId={schoolId} catalog={data.catalog} onDone={reload} />}
      {(dialog === "suspend" || dialog === "cancel") && (
        <ReasonDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={dialog === "suspend" ? "Suspend subscription" : "Cancel subscription"}
          description={dialog === "suspend" ? "The plan is paused. Reactivate it any time." : "The plan ends now. Add-on licenses stay until you revoke them."}
          label={dialog === "suspend" ? "Suspend" : "Cancel subscription"}
          onSubmit={async (reason) => {
            if (await run({ action: "status", status: dialog === "suspend" ? "suspended" : "cancelled", note: reason })) setDialog(null);
          }}
        />
      )}
      {payInvoice && (
        <RecordPaymentDialog
          open
          onOpenChange={(o) => !o && setPayInvoice(null)}
          title={`Record payment for ${payInvoice.invoiceNo}`}
          amount={payInvoice.total}
          onSubmit={async (p) => {
            if (await run({ action: "mark_paid", ...p }, `/superadmin/subscriptions/invoices/${payInvoice._id}`)) setPayInvoice(null);
          }}
        />
      )}
      {voiding && (
        <ReasonDialog open onOpenChange={(o) => !o && setVoiding(null)} title={`Void ${voiding.invoiceNo}?`} description="A void invoice stays on record but is no longer payable." label="Void invoice" onSubmit={async (reason) => {
          if (await run({ action: "void", reason }, `/superadmin/subscriptions/invoices/${voiding._id}`)) setVoiding(null);
        }} />
      )}
      {revoking && (
        <ReasonDialog open onOpenChange={(o) => !o && setRevoking(null)} title={`Revoke ${revoking.featureName}?`} description="The school loses this feature immediately." label="Revoke license" onSubmit={async (reason) => {
          if (await run({ action: "revoke", reason }, `/superadmin/subscriptions/licenses/${revoking._id}`)) setRevoking(null);
        }} />
      )}
      {extending && (
        <ExtendLicenseDialog open onOpenChange={(o) => !o && setExtending(null)} current={extending.endDate} featureName={extending.featureName} onSubmit={async (endDate) => {
          if (await run({ action: "extend", endDate }, `/superadmin/subscriptions/licenses/${extending._id}`)) setExtending(null);
        }} />
      )}
    </div>
  );
}

function ListOrEmpty({ empty, icon, title, description, children }: { empty: boolean; icon: typeof Layers; title: string; description: string; children: React.ReactNode }) {
  if (empty) return <EmptyBlock icon={icon} title={title} description={description} />;
  return <ul className="divide-y divide-border/60">{children}</ul>;
}

function Row({ icon, title, sub, children }: { icon: React.ReactNode; title: React.ReactNode; sub: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</span>
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold">{title}</p>
          <p className="truncate text-[12px] text-muted-foreground">{sub}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:justify-end">{children}</div>
    </li>
  );
}
