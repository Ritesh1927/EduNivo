"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BadgePercent, CalendarClock, KeyRound, Layers, Loader2, Package, Puzzle, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { CYCLE_LABELS, CYCLE_MONTHS, FEATURE_CATEGORY_LABELS, addMonths, formatMoney, type PaymentMethod, type SubscriptionCycle } from "@/lib/subscriptions/options";
import { PRIMARY_CTA } from "@/components/super-admin/ui";
import { FormBlock, FormField, Segmented, fieldClass } from "@/components/partners/admin/forms";
import { useSaData } from "@/components/partners/admin/kit";
import { FeatureIcon } from "@/components/subscriptions/shared/icons";
import { dateInput, fmtDate } from "@/components/subscriptions/shared/status";
import type { PackageRecord, SubscriptionRecord } from "@/components/subscriptions/shared/types";
import { MethodSelect } from "./ActionDialogs";

type Offline = Exclude<PaymentMethod, "razorpay">;

function DialogFrame({ open, onOpenChange, busy, icon: Icon, title, description, wide, children }: { open: boolean; onOpenChange: (o: boolean) => void; busy: boolean; icon: typeof Layers; title: string; description?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className={cn("flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 max-lg:max-h-[92vh] max-lg:overflow-hidden max-lg:pb-0", wide ? "sm:max-w-[720px]" : "sm:max-w-[520px]")}>
        <header className="flex items-start gap-3.5 border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20"><Icon className="h-5 w-5" /></span>
          <div className="min-w-0">
            <DialogTitle className="font-heading text-[18px] font-bold tracking-tight">{title}</DialogTitle>
            {description && <DialogDescription className="text-[13px]">{description}</DialogDescription>}
          </div>
        </header>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function DialogFooter({ busy, onCancel, label, icon: Icon }: { busy: boolean; onCancel: () => void; label: string; icon: typeof Layers }) {
  return (
    <footer className="flex justify-end gap-2 border-t border-border/60 bg-muted/30 px-5 py-3.5 sm:px-6">
      <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={onCancel} disabled={busy}>Cancel</Button>
      <Button type="submit" className={cn("h-10 px-5", PRIMARY_CTA)} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />} {label}
      </Button>
    </footer>
  );
}

const CYCLES: SubscriptionCycle[] = ["monthly", "quarterly", "half_yearly", "yearly", "custom"];

// ---- Assign / change package ------------------------------------------------

export function AssignDialog({ open, onOpenChange, schoolId, schoolName, current, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; schoolId: string; schoolName: string; current: SubscriptionRecord | null; onDone: () => void }) {
  const { data: packages } = useSaData<PackageRecord[]>(open ? "/superadmin/subscriptions/packages" : null);
  const choices = useMemo(() => (packages ?? []).filter((p) => p.status === "published" || p._id === current?.packageId), [packages, current]);
  const [packageId, setPackageId] = useState(current?.packageId ?? "");
  const [cycle, setCycle] = useState<SubscriptionCycle>((current?.billingCycle as SubscriptionCycle) ?? "yearly");
  const [months, setMonths] = useState(String(current?.months ?? 12));
  const [startDate, setStartDate] = useState(dateInput(new Date()));
  const [price, setPrice] = useState("");
  const [priceTouched, setPriceTouched] = useState(false);
  const [quote, setQuote] = useState<{ list: number; negotiated: number; hasCustomPricing: boolean; customNote: string } | null>(null);
  const [status, setStatus] = useState<"active" | "trial">("active");
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "pending">("pending");
  const [method, setMethod] = useState<Offline>("bank_transfer");
  const [reference, setReference] = useState("");
  const [createInvoice, setCreateInvoice] = useState(true);
  const [autoRenew, setAutoRenew] = useState(current?.autoRenew ?? false);
  const [notes, setNotes] = useState(current?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const termMonths = cycle === "custom" ? Math.max(1, Number(months) || 1) : CYCLE_MONTHS[cycle];

  useEffect(() => {
    if (!open || !packageId) return;
    let cancelled = false;
    saRequest(`/superadmin/subscriptions/schools/${schoolId}/quote?packageId=${packageId}&cycle=${cycle}&months=${termMonths}`)
      .then((r) => {
        if (cancelled) return;
        setQuote(r.data);
        if (!priceTouched) setPrice(String(r.data.negotiated));
      })
      .catch(() => !cancelled && setQuote(null));
    return () => {
      cancelled = true;
    };
  }, [open, packageId, cycle, termMonths, schoolId, priceTouched]);

  const negotiated = Number(price);
  const discount = quote && quote.list > 0 && price !== "" ? Math.max(0, quote.list - negotiated) : 0;
  const renewal = startDate ? addMonths(new Date(startDate), termMonths) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!packageId) er.packageId = "Choose a package.";
    if (price === "" || Number.isNaN(negotiated) || negotiated < 0) er.price = "Enter the agreed price.";
    if (cycle === "custom" && !(Number(months) >= 1 && Number(months) <= 60)) er.months = "1 to 60 months.";
    if (!startDate) er.startDate = "Choose a start date.";
    if (paymentStatus === "paid" && reference.trim().length < 2) er.reference = "Enter the payment reference.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const res = await saRequest(`/superadmin/subscriptions/schools/${schoolId}`, {
        method: "PUT",
        body: { packageId, billingCycle: cycle, months: cycle === "custom" ? Number(months) : undefined, negotiatedPrice: negotiated, startDate: new Date(`${startDate}T00:00:00+05:30`).toISOString(), status, paymentStatus, paymentMethod: method, paymentReference: reference.trim(), createInvoice, autoRenew, notes: notes.trim() },
      });
      toast.success(res.message);
      onDone();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogFrame open={open} onOpenChange={onOpenChange} busy={busy} icon={Package} wide title={current ? `Change plan for ${schoolName}` : `Assign a package to ${schoolName}`} description="Pick a package and enter the price you agreed with this school.">
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <FormBlock icon={Layers} title="Package & term">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Package" htmlFor="as-pkg" error={errors.packageId}>
                <Select value={packageId} onValueChange={(v) => { if (v) { setPackageId(v); setPriceTouched(false); } }}>
                  <SelectTrigger id="as-pkg" aria-invalid={!!errors.packageId} className={cn(fieldClass, "w-full")}><SelectValue placeholder="Choose a package" /></SelectTrigger>
                  <SelectContent>
                    {choices.map((p) => <SelectItem key={p._id} value={p._id}>{p.name} · {formatMoney(p.monthlyPrice)}/mo</SelectItem>)}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Start date" htmlFor="as-start" error={errors.startDate} hint={renewal ? `Renews on ${fmtDate(renewal)}` : undefined}>
                <Input id="as-start" type="date" value={startDate} aria-invalid={!!errors.startDate} onChange={(e) => setStartDate(e.target.value)} className={fieldClass} />
              </FormField>
              <FormField label="Billing cycle" htmlFor="as-cycle" className="sm:col-span-2">
                <Segmented value={cycle} onChange={(v) => { setCycle(v); setPriceTouched(false); }} label="Billing cycle" options={CYCLES.map((c) => ({ value: c, label: CYCLE_LABELS[c] }))} className="flex-wrap" />
              </FormField>
              {cycle === "custom" && (
                <FormField label="Months" htmlFor="as-months" error={errors.months}>
                  <Input id="as-months" inputMode="numeric" value={months} aria-invalid={!!errors.months} onChange={(e) => { setMonths(e.target.value.replace(/\D/g, "").slice(0, 2)); setPriceTouched(false); }} className={fieldClass} />
                </FormField>
              )}
            </div>
          </FormBlock>

          <FormBlock icon={BadgePercent} title="Negotiated price" description={`For the whole ${termMonths}-month term, before tax.`}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Agreed price (₹)" htmlFor="as-price" error={errors.price} hint={quote?.hasCustomPricing && !priceTouched ? `From this school's saved pricing${quote.customNote ? `: ${quote.customNote}` : ""}` : undefined}>
                <Input id="as-price" inputMode="decimal" value={price} aria-invalid={!!errors.price} onChange={(e) => { setPrice(e.target.value.replace(/[^\d.]/g, "")); setPriceTouched(true); }} className={cn(fieldClass, "text-[15px] font-semibold")} />
              </FormField>
              <div className="rounded-xl bg-muted/50 p-3 text-[12.5px] ring-1 ring-border/60">
                <p className="flex justify-between"><span className="text-muted-foreground">List price</span><span className="tabular-nums">{quote ? formatMoney(quote.list) : "—"}</span></p>
                <p className="mt-1 flex justify-between"><span className="text-muted-foreground">Discount</span><span className="font-semibold text-success tabular-nums">{discount > 0 ? `− ${formatMoney(discount)} (${Math.round((discount / (quote?.list || 1)) * 1000) / 10}%)` : "—"}</span></p>
                <p className="mt-1 flex justify-between border-t border-border pt-1 font-semibold"><span>Per month</span><span className="tabular-nums">{price !== "" ? formatMoney(negotiated / termMonths) : "—"}</span></p>
              </div>
            </div>
          </FormBlock>

          <FormBlock icon={CalendarClock} title="Status & payment">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Status" htmlFor="as-status">
                <Segmented value={status} onChange={setStatus} label="Status" options={[{ value: "active", label: "Active" }, { value: "trial", label: "Trial" }]} />
              </FormField>
              <FormField label="Payment" htmlFor="as-paid">
                <Segmented value={paymentStatus} onChange={setPaymentStatus} label="Payment" options={[{ value: "pending", label: "Not paid yet" }, { value: "paid", label: "Already paid" }]} />
              </FormField>
              {paymentStatus === "paid" && (
                <>
                  <FormField label="Paid by" htmlFor="as-method"><MethodSelect id="as-method" value={method} onChange={setMethod} /></FormField>
                  <FormField label="Payment reference" htmlFor="as-ref" error={errors.reference}>
                    <Input id="as-ref" value={reference} maxLength={80} aria-invalid={!!errors.reference} onChange={(e) => setReference(e.target.value)} className={fieldClass} placeholder="UTR / cheque no." />
                  </FormField>
                </>
              )}
              <label className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 p-3 ring-1 ring-border/60">
                <span>
                  <span className="block text-[13px] font-semibold">Create invoice</span>
                  <span className="block text-[11.5px] text-muted-foreground">{paymentStatus === "paid" ? "Issued as paid." : "Issued as due; the school can pay online."}</span>
                </span>
                <Switch checked={createInvoice} onCheckedChange={setCreateInvoice} aria-label="Create invoice" />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 p-3 ring-1 ring-border/60">
                <span>
                  <span className="block text-[13px] font-semibold">Auto-renew reminder</span>
                  <span className="block text-[11.5px] text-muted-foreground">Flag this plan to renew at the same terms.</span>
                </span>
                <Switch checked={autoRenew} onCheckedChange={setAutoRenew} aria-label="Auto-renew" />
              </label>
              <FormField label="Internal notes" htmlFor="as-notes" className="sm:col-span-2">
                <Textarea id="as-notes" value={notes} maxLength={500} rows={2} onChange={(e) => setNotes(e.target.value)} className="rounded-xl" placeholder="e.g. 3-year deal signed by the principal" />
              </FormField>
            </div>
          </FormBlock>
          {current && <p className="text-[12px] text-muted-foreground">The school moves to the new package&apos;s features right away. Add-on licenses they bought stay active.</p>}
        </div>
        <DialogFooter busy={busy} onCancel={() => onOpenChange(false)} label={current ? "Change plan" : "Assign package"} icon={Package} />
      </form>
    </DialogFrame>
  );
}

// ---- Renew --------------------------------------------------------------------

export function RenewDialog({ open, onOpenChange, sub, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; sub: SubscriptionRecord; onDone: () => void }) {
  const [price, setPrice] = useState(String(sub.negotiatedPrice));
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "pending">("pending");
  const [method, setMethod] = useState<Offline>("bank_transfer");
  const [reference, setReference] = useState("");
  const [createInvoice, setCreateInvoice] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const from = new Date(sub.renewalDate).getTime() > now ? new Date(sub.renewalDate) : new Date(now);
  const until = addMonths(from, sub.months);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (price === "" || Number(price) < 0 || Number.isNaN(Number(price))) er.price = "Enter the renewal price.";
    if (paymentStatus === "paid" && reference.trim().length < 2) er.reference = "Enter the payment reference.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const res = await saRequest(`/superadmin/subscriptions/schools/${sub.schoolId}`, { method: "PATCH", body: { action: "renew", price: Number(price), paymentStatus, paymentMethod: method, paymentReference: reference.trim(), createInvoice } });
      toast.success(res.message);
      onDone();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to renew.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogFrame open={open} onOpenChange={onOpenChange} busy={busy} icon={RotateCw} title={`Renew ${sub.packageName}`} description={`Extends the plan by ${sub.months} month${sub.months === 1 ? "" : "s"}: ${fmtDate(from)} → ${fmtDate(until)}.`}>
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 py-5 sm:grid-cols-2 sm:px-6">
          <FormField label="Renewal price (₹)" htmlFor="rn-price" error={errors.price} hint={`List price ${formatMoney(sub.originalPrice)}`}>
            <Input id="rn-price" inputMode="decimal" value={price} aria-invalid={!!errors.price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} className={fieldClass} />
          </FormField>
          <FormField label="Payment" htmlFor="rn-paid">
            <Segmented value={paymentStatus} onChange={setPaymentStatus} label="Payment" options={[{ value: "pending", label: "Not paid" }, { value: "paid", label: "Paid" }]} />
          </FormField>
          {paymentStatus === "paid" && (
            <>
              <FormField label="Paid by" htmlFor="rn-method"><MethodSelect id="rn-method" value={method} onChange={setMethod} /></FormField>
              <FormField label="Reference" htmlFor="rn-ref" error={errors.reference}>
                <Input id="rn-ref" value={reference} maxLength={80} aria-invalid={!!errors.reference} onChange={(e) => setReference(e.target.value)} className={fieldClass} />
              </FormField>
            </>
          )}
          <label className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 p-3 ring-1 ring-border/60 sm:col-span-2">
            <span className="text-[13px] font-semibold">Create renewal invoice</span>
            <Switch checked={createInvoice} onCheckedChange={setCreateInvoice} aria-label="Create renewal invoice" />
          </label>
        </div>
        <DialogFooter busy={busy} onCancel={() => onOpenChange(false)} label="Renew" icon={RotateCw} />
      </form>
    </DialogFrame>
  );
}

// ---- Extra features (custom grants inside the subscription) -----------------

interface CatalogLite {
  key: string;
  name: string;
  category: string;
  icon: string;
  isCore: boolean;
  status: string;
}

export function ExtraFeaturesDialog({ open, onOpenChange, sub, catalog, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; sub: SubscriptionRecord; catalog: CatalogLite[]; onDone: () => void }) {
  const [keys, setKeys] = useState<string[]>(sub.extraFeatureKeys);
  const [busy, setBusy] = useState(false);
  const candidates = catalog.filter((f) => !f.isCore && !sub.featureKeys.includes(f.key));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await saRequest(`/superadmin/subscriptions/schools/${sub.schoolId}`, { method: "PATCH", body: { action: "features", extraFeatureKeys: keys } });
      toast.success(res.message);
      onDone();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogFrame open={open} onOpenChange={onOpenChange} busy={busy} icon={Puzzle} wide title="Extra features in this plan" description={`Turn on features outside ${sub.packageName} for this school only, at no extra charge. Paid add-ons are separate.`}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {candidates.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-muted-foreground">This package already includes every feature.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {candidates.map((f) => {
                const on = keys.includes(f.key);
                return (
                  <li key={f.key}>
                    <label className={cn("flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 transition-colors", on ? "bg-primary/5 ring-primary/40" : "ring-border hover:bg-muted/50")}>
                      <FeatureIcon name={f.icon} className="h-4 w-4 text-primary" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold">{f.name}</span>
                        <span className="block text-[11.5px] text-muted-foreground">{FEATURE_CATEGORY_LABELS[f.category as keyof typeof FEATURE_CATEGORY_LABELS] ?? f.category}</span>
                      </span>
                      <Switch checked={on} onCheckedChange={(v) => setKeys((k) => (v ? [...k, f.key] : k.filter((x) => x !== f.key)))} aria-label={f.name} />
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <DialogFooter busy={busy} onCancel={() => onOpenChange(false)} label="Save features" icon={Puzzle} />
      </form>
    </DialogFrame>
  );
}

// ---- Grant a license --------------------------------------------------------

export function GrantLicenseDialog({ open, onOpenChange, schoolId, catalog, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; schoolId: string; catalog: CatalogLite[]; onDone: () => void }) {
  const [featureKey, setFeatureKey] = useState("");
  const [noEnd, setNoEnd] = useState(false);
  const [now] = useState(() => Date.now());
  const [endDate, setEndDate] = useState(() => dateInput(new Date(now + 30 * 86_400_000)));
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const tomorrow = dateInput(new Date(now + 86_400_000));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!featureKey) er.featureKey = "Choose a feature.";
    if (!noEnd && (!endDate || endDate < tomorrow)) er.endDate = "Choose a date from tomorrow onwards.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const res = await saRequest(`/superadmin/subscriptions/schools/${schoolId}/licenses`, { method: "POST", body: { featureKey, endDate: noEnd ? null : new Date(`${endDate}T23:59:59+05:30`).toISOString(), note: note.trim() } });
      toast.success(res.message);
      onDone();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to grant.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogFrame open={open} onOpenChange={onOpenChange} busy={busy} icon={KeyRound} title="Grant a license" description="Switch on a feature for this school without a payment, e.g. a trial or a goodwill gesture.">
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <FormField label="Feature" htmlFor="gl-feature" error={errors.featureKey}>
            <Select value={featureKey} onValueChange={(v) => v && setFeatureKey(v)}>
              <SelectTrigger id="gl-feature" aria-invalid={!!errors.featureKey} className={cn(fieldClass, "w-full")}><SelectValue placeholder="Choose a feature" /></SelectTrigger>
              <SelectContent>
                {catalog.filter((f) => !f.isCore && f.status !== "inactive").map((f) => <SelectItem key={f.key} value={f.key}>{f.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </FormField>
          <label className="flex items-center justify-between rounded-xl bg-muted/50 p-3 ring-1 ring-border/60">
            <span className="text-[13px] font-medium">No end date</span>
            <Switch checked={noEnd} onCheckedChange={setNoEnd} aria-label="No end date" />
          </label>
          {!noEnd && (
            <FormField label="Active until" htmlFor="gl-end" error={errors.endDate}>
              <Input id="gl-end" type="date" min={tomorrow} value={endDate} aria-invalid={!!errors.endDate} onChange={(e) => setEndDate(e.target.value)} className={fieldClass} />
            </FormField>
          )}
          <FormField label="Note for the school (optional)" htmlFor="gl-note">
            <Input id="gl-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={fieldClass} placeholder="e.g. 30-day free trial" />
          </FormField>
        </div>
        <DialogFooter busy={busy} onCancel={() => onOpenChange(false)} label="Grant license" icon={KeyRound} />
      </form>
    </DialogFrame>
  );
}
