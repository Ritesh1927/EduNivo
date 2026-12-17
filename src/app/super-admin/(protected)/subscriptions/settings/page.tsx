"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Building, CheckCircle2, History, Loader2, Receipt, Save, Settings2, ShieldCheck, Store, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, PRIMARY_CTA } from "@/components/super-admin/ui";
import { FilterTabs, PaginationBar, SearchBox, Toolbar, usePagedList, useSaData } from "@/components/partners/admin/kit";
import { FormBlock, FormField, fieldClass } from "@/components/partners/admin/forms";
import { fmtDate } from "@/components/subscriptions/shared/status";

interface Settings {
  enforceFeatureAccess: boolean;
  allowAddonPurchase: boolean;
  taxPercent: number;
  taxLabel: string;
  invoicePrefix: string;
  paymentTermsDays: number;
  renewalWindowDays: number;
  seller: { name: string; legalName: string; address: string; gstin: string; email: string; phone: string };
  invoiceFooter: string;
  updatedByName: string;
  updatedAt: string | null;
  razorpayEnabled: boolean;
  webhookConfigured: boolean;
}

type Tab = "settings" | "audit";

export default function SubscriptionSettingsPage() {
  const [tab, setTab] = useState<Tab>("settings");
  const { data, error, reload } = useSaData<Settings>("/superadmin/subscriptions/settings");
  return (
    <div className="space-y-6">
      <AdminPageHeader title="Subscription Settings" description="Tax, invoicing, the Add-on Store, feature access and the audit log." icon={Settings2} actions={<FilterTabs label="Section" value={tab} onChange={setTab} options={[{ value: "settings", label: "Settings" }, { value: "audit", label: "Audit log" }]} />} />
      {tab === "audit" ? <AuditLog /> : error && !data ? <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel> : !data ? <Skeleton className="h-[600px] rounded-2xl" /> : <SettingsForm key={data.updatedAt ?? "x"} initial={data} onSaved={reload} />}
    </div>
  );
}

function SettingsForm({ initial, onSaved }: { initial: Settings; onSaved: () => void }) {
  const [s, setS] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmEnforce, setConfirmEnforce] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }));
  const setSeller = (k: keyof Settings["seller"], v: string) => setS((x) => ({ ...x, seller: { ...x.seller, [k]: v } }));

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const er: Record<string, string> = {};
    if (!(s.taxPercent >= 0 && s.taxPercent <= 50)) er.taxPercent = "0 to 50.";
    if (!/^[A-Z0-9]{2,8}$/.test(s.invoicePrefix)) er.invoicePrefix = "2-8 letters or numbers.";
    if (s.seller.name.trim().length < 2) er.sellerName = "Enter the business name.";
    if (s.seller.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s.seller.gstin)) er.gstin = "Enter a valid 15-character GSTIN.";
    if (s.seller.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.seller.email)) er.email = "Enter a valid email.";
    setErrors(er);
    if (Object.keys(er).length) return toast.error("Check the highlighted fields.");
    if (s.enforceFeatureAccess && !initial.enforceFeatureAccess && !confirmEnforce) return setConfirmEnforce(true);
    setBusy(true);
    try {
      const res = await saRequest("/superadmin/subscriptions/settings", {
        method: "PATCH",
        body: { enforceFeatureAccess: s.enforceFeatureAccess, allowAddonPurchase: s.allowAddonPurchase, taxPercent: Number(s.taxPercent), taxLabel: s.taxLabel, invoicePrefix: s.invoicePrefix, paymentTermsDays: Number(s.paymentTermsDays), renewalWindowDays: Number(s.renewalWindowDays), seller: s.seller, invoiceFooter: s.invoiceFooter },
      });
      toast.success(res.message);
      setConfirmEnforce(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setBusy(false);
    }
  };

  const num = (v: string) => (v === "" ? 0 : Number(v.replace(/[^\d.]/g, "")));

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <FormBlock icon={ShieldCheck} title="Feature access" description="Whether a school's package decides which modules it can open.">
          <label className="flex items-start justify-between gap-4 rounded-xl bg-muted/50 p-4 ring-1 ring-border/60">
            <span>
              <span className="block text-[13.5px] font-semibold">Enforce feature access</span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">On: schools <b>with a package</b> only see the modules their plan and add-ons include; other modules show a lock with “Add to plan”. Schools without a package are never affected. Off (default): everyone sees every module.</span>
            </span>
            <Switch checked={s.enforceFeatureAccess} onCheckedChange={(v) => set("enforceFeatureAccess", v)} aria-label="Enforce feature access" />
          </label>
          {s.enforceFeatureAccess && !initial.enforceFeatureAccess && <p className="mt-3 flex items-start gap-2 text-[12.5px] text-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Check every subscribed school has the right package before saving.</p>}
        </FormBlock>
        <FormBlock icon={Store} title="Add-on Store" description="What schools can buy by themselves.">
          <label className="flex items-start justify-between gap-4 rounded-xl bg-muted/50 p-4 ring-1 ring-border/60">
            <span>
              <span className="block text-[13.5px] font-semibold">Allow add-on purchases</span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">Turn off to pause checkout for every school.</span>
            </span>
            <Switch checked={s.allowAddonPurchase} onCheckedChange={(v) => set("allowAddonPurchase", v)} aria-label="Allow add-on purchases" />
          </label>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField label="Renewal window (days)" htmlFor="st-window" hint="Schools can renew an add-on this many days before it ends.">
              <Input id="st-window" inputMode="numeric" value={String(s.renewalWindowDays)} onChange={(e) => set("renewalWindowDays", Math.min(90, num(e.target.value)))} className={fieldClass} />
            </FormField>
            <div className="space-y-2 rounded-xl p-3 text-[12.5px] ring-1 ring-border/60">
              <p className="flex items-center gap-2">{initial.razorpayEnabled ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-destructive" />} Razorpay keys {initial.razorpayEnabled ? "configured" : "missing"}</p>
              <p className="flex items-center gap-2">{initial.webhookConfigured ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-warning" />} Webhook secret {initial.webhookConfigured ? "set" : "not set"}</p>
              <p className="text-[11.5px] text-muted-foreground">Webhook URL: <span className="font-mono">/api/subscription/webhook</span> (events: payment.captured, order.paid)</p>
            </div>
          </div>
        </FormBlock>
      </div>

      <FormBlock icon={Receipt} title="Tax & invoicing">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Tax label" htmlFor="st-taxlabel"><Input id="st-taxlabel" value={s.taxLabel} maxLength={20} onChange={(e) => set("taxLabel", e.target.value)} className={fieldClass} /></FormField>
          <FormField label="Tax rate (%)" htmlFor="st-tax" error={errors.taxPercent}><Input id="st-tax" inputMode="decimal" value={String(s.taxPercent)} aria-invalid={!!errors.taxPercent} onChange={(e) => set("taxPercent", num(e.target.value))} className={fieldClass} /></FormField>
          <FormField label="Invoice prefix" htmlFor="st-prefix" error={errors.invoicePrefix} hint={`e.g. ${s.invoicePrefix || "EDU"}-INV-${new Date().getFullYear()}-0001`}><Input id="st-prefix" value={s.invoicePrefix} maxLength={8} aria-invalid={!!errors.invoicePrefix} onChange={(e) => set("invoicePrefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} className={cn(fieldClass, "font-mono")} /></FormField>
          <FormField label="Payment terms (days)" htmlFor="st-terms" hint="Due date on unpaid invoices."><Input id="st-terms" inputMode="numeric" value={String(s.paymentTermsDays)} onChange={(e) => set("paymentTermsDays", Math.min(120, num(e.target.value)))} className={fieldClass} /></FormField>
          <FormField label="Invoice footer note" htmlFor="st-footer" className="sm:col-span-2 lg:col-span-4"><Textarea id="st-footer" value={s.invoiceFooter} maxLength={400} rows={2} onChange={(e) => set("invoiceFooter", e.target.value)} className="rounded-xl" placeholder="e.g. Bank: HDFC · A/C 0000 · IFSC HDFC0000000" /></FormField>
        </div>
      </FormBlock>

      <FormBlock icon={Building} title="Seller details on invoices" description="Copied onto each invoice when it's issued.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Business name" htmlFor="st-sname" error={errors.sellerName}><Input id="st-sname" value={s.seller.name} aria-invalid={!!errors.sellerName} onChange={(e) => setSeller("name", e.target.value)} className={fieldClass} /></FormField>
          <FormField label="Legal entity" htmlFor="st-legal"><Input id="st-legal" value={s.seller.legalName} onChange={(e) => setSeller("legalName", e.target.value)} className={fieldClass} /></FormField>
          <FormField label="GSTIN" htmlFor="st-gstin" error={errors.gstin}><Input id="st-gstin" value={s.seller.gstin} maxLength={15} aria-invalid={!!errors.gstin} onChange={(e) => setSeller("gstin", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} className={cn(fieldClass, "font-mono")} /></FormField>
          <FormField label="Email" htmlFor="st-email" error={errors.email}><Input id="st-email" type="email" value={s.seller.email} aria-invalid={!!errors.email} onChange={(e) => setSeller("email", e.target.value)} className={fieldClass} /></FormField>
          <FormField label="Phone" htmlFor="st-phone"><Input id="st-phone" value={s.seller.phone} onChange={(e) => setSeller("phone", e.target.value)} className={fieldClass} /></FormField>
          <FormField label="Address" htmlFor="st-address" className="sm:col-span-2"><Textarea id="st-address" value={s.seller.address} maxLength={300} rows={2} onChange={(e) => setSeller("address", e.target.value)} className="rounded-xl" /></FormField>
        </div>
      </FormBlock>

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[12px] text-muted-foreground">{initial.updatedByName ? `Last changed by ${initial.updatedByName} on ${fmtDate(initial.updatedAt, true)}` : "Using default settings."}</p>
        <Button type="submit" className={cn("h-11 px-6", PRIMARY_CTA)} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save settings</Button>
      </div>
      <ConfirmDialog open={confirmEnforce} onOpenChange={setConfirmEnforce} variant="default" title="Turn on feature access?" description="Schools on a package will only see the modules their plan and add-ons include, starting on their next page load. Schools without a package are not affected. You can turn this off at any time." confirmLabel="Turn on and save" loading={busy} onConfirm={() => submit()} />
    </form>
  );
}

interface AuditRow {
  _id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entity: string;
  summary: string;
  ip: string;
  createdAt: string;
}

function AuditLog() {
  const [entity, setEntity] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<AuditRow>("/superadmin/subscriptions/audit", { entity, q, page });
  return (
    <AdminPanel>
      <Toolbar>
        <FilterTabs label="Area" value={entity} onChange={(v) => { setEntity(v); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "subscription", label: "Subscriptions" }, { value: "order", label: "Orders" }, { value: "invoice", label: "Invoices" }, { value: "license", label: "Licenses" }, { value: "package", label: "Packages" }, { value: "feature", label: "Features" }, { value: "pricing", label: "Pricing" }, { value: "settings", label: "Settings" }]} />
        <div className="flex flex-1 justify-end"><SearchBox placeholder="Search the log" onSearch={(v) => { setQ(v); setPage(1); }} className="max-w-xs" /></div>
      </Toolbar>
      {list.error ? (
        <ErrorBlock message={list.error} onRetry={list.reload} />
      ) : list.loading && list.firstLoad ? (
        <div className="space-y-2 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-xl" />)}</div>
      ) : list.rows.length === 0 ? (
        <EmptyBlock icon={History} title="Nothing logged yet" description="Every change in Subscription Management is recorded here." />
      ) : (
        <ul className="divide-y divide-border/60">
          {list.rows.map((r) => (
            <li key={r._id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
              <span className="w-40 shrink-0 text-[12px] text-muted-foreground tabular-nums">{fmtDate(r.createdAt, true)}</span>
              <span className="min-w-0 flex-1 text-[13px]"><span className="font-semibold">{r.actorName}</span> <span className="text-muted-foreground">·</span> {r.summary}</span>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{r.action}</span>
            </li>
          ))}
        </ul>
      )}
      <PaginationBar pagination={list.pagination} onPage={setPage} />
    </AdminPanel>
  );
}
