"use client";

import type { ComponentType, ReactNode } from "react";
import { CalendarClock, Coins, Infinity as InfinityIcon, Megaphone } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useSaData } from "./kit";

// Shared form pieces for promo-code terms (approve, create, bulk create,
// edit) and the partner / campaign pickers.

export type AmountType = "flat" | "percentage";

export interface TermsState {
  discountType: AmountType;
  discountValue: string;
  commissionType: AmountType;
  commissionValue: string;
  commissionPlan: "first_payment" | "lifetime";
  renewalCommissionValue: string;
  campaignId: string;
  validity: "unlimited" | "date";
  expiresAt: string;
  usageLimit: string;
}

export interface PartnerSettingsRecord {
  applicationsOpen: boolean;
  referralWindowDays: number;
  minWithdrawal: number;
  autoApproveCommissions: boolean;
  campaignEndingAlertDays: number;
  defaultCommissionType: AmountType;
  defaultCommissionValue: number;
  defaultCommissionPlan: "first_payment" | "lifetime";
  defaultDiscountType: AmountType;
  defaultDiscountValue: number;
}

export function defaultTerms(s: PartnerSettingsRecord | null): TermsState {
  return {
    discountType: s?.defaultDiscountType ?? "percentage",
    discountValue: String(s?.defaultDiscountValue ?? 10),
    commissionType: s?.defaultCommissionType ?? "percentage",
    commissionValue: String(s?.defaultCommissionValue ?? 20),
    commissionPlan: s?.defaultCommissionPlan ?? "first_payment",
    renewalCommissionValue: "",
    campaignId: "",
    validity: "unlimited",
    expiresAt: "",
    usageLimit: "",
  };
}

/** Terms from an existing code record (edit / duplicate). */
export function termsFromCode(c: {
  discountType: AmountType; discountValue: number; commissionType: AmountType; commissionValue: number; commissionPlan: "first_payment" | "lifetime";
  renewalCommissionValue: number | null; campaign: { _id: string } | null; expiresAt: string | null; usageLimit: number | null;
}): TermsState {
  return {
    discountType: c.discountType,
    discountValue: String(c.discountValue),
    commissionType: c.commissionType,
    commissionValue: String(c.commissionValue),
    commissionPlan: c.commissionPlan,
    renewalCommissionValue: c.renewalCommissionValue == null ? "" : String(c.renewalCommissionValue),
    campaignId: c.campaign?._id ?? "",
    validity: c.expiresAt ? "date" : "unlimited",
    expiresAt: c.expiresAt ? c.expiresAt.slice(0, 10) : "",
    usageLimit: c.usageLimit == null ? "" : String(c.usageLimit),
  };
}

/** Client-side checks mirroring the server schema. Returns field -> message. */
export function validateTerms(t: TermsState): Record<string, string> {
  const e: Record<string, string> = {};
  const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
  const dv = num(t.discountValue);
  const cv = num(t.commissionValue);
  if (!(dv >= 0)) e.discountValue = "Enter a discount (0 for none).";
  else if (t.discountType === "percentage" && dv > 100) e.discountValue = "Max 100%.";
  if (!(cv >= 0)) e.commissionValue = "Enter a commission.";
  else if (t.commissionType === "percentage" && cv > 100) e.commissionValue = "Max 100%.";
  if (t.commissionPlan === "lifetime" && t.renewalCommissionValue.trim()) {
    const rv = num(t.renewalCommissionValue);
    if (!(rv >= 0)) e.renewalCommissionValue = "Enter a number or leave blank.";
    else if (t.commissionType === "percentage" && rv > 100) e.renewalCommissionValue = "Max 100%.";
  }
  if (t.validity === "date") {
    if (!t.expiresAt) e.expiresAt = "Choose the expiry date.";
    else if (new Date(`${t.expiresAt}T23:59:59`).getTime() < Date.now()) e.expiresAt = "Choose a future date.";
  }
  if (t.usageLimit.trim() && !(Number.isInteger(Number(t.usageLimit)) && Number(t.usageLimit) >= 1)) e.usageLimit = "Whole number, 1 or more.";
  return e;
}

/** API body fields for the terms. Expiry is the end of the chosen day. */
export function termsPayload(t: TermsState) {
  return {
    discountType: t.discountType,
    discountValue: Number(t.discountValue),
    commissionType: t.commissionType,
    commissionValue: Number(t.commissionValue),
    commissionPlan: t.commissionPlan,
    renewalCommissionValue: t.commissionPlan === "lifetime" && t.renewalCommissionValue.trim() ? Number(t.renewalCommissionValue) : null,
    campaignId: t.campaignId || null,
    expiresAt: t.validity === "date" && t.expiresAt ? new Date(`${t.expiresAt}T23:59:59`).toISOString() : null,
    usageLimit: t.usageLimit.trim() ? Number(t.usageLimit) : null,
  };
}

// ---- Building blocks ------------------------------------------------------------------

/** Every control in these forms is 40px tall; the Select needs its size attribute overridden. */
export const fieldClass = "h-10 rounded-xl data-[size=default]:h-10";

export function FormField({ label, error, hint, children, className, htmlFor }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-[12.5px] font-semibold text-foreground/85">{label}</Label>
      {children}
      {error ? <p role="alert" className="text-[12px] text-destructive">{error}</p> : hint ? <p className="text-[11.5px] leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** A titled group inside a dialog: quiet card, icon, one-line description. */
export function FormBlock({ icon: Icon, title, description, children, className }: { icon: ComponentType<{ className?: string }>; title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl bg-card p-4 ring-1 ring-border/70 sm:p-5", className)}>
      <header className="mb-4 flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-[13.5px] font-semibold text-foreground">{title}</h3>
          {description && <p className="text-[12px] text-muted-foreground">{description}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

/** Small two-option switch (e.g. % | ₹, No expiry | Until a date). */
export function Segmented<V extends string>({ value, onChange, options, label, className }: { value: V; onChange: (v: V) => void; options: { value: V; label: ReactNode }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex shrink-0 rounded-lg bg-muted p-0.5", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-md px-2.5 py-1 text-[12.5px] font-semibold transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "bg-card text-foreground shadow-sm ring-1 ring-border/70" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Number input with a built-in % | ₹ switch. */
function AmountField({ id, type, value, onType, onValue, invalid, placeholder }: { id: string; type: AmountType; value: string; onType: (t: AmountType) => void; onValue: (v: string) => void; invalid?: boolean; placeholder?: string }) {
  return (
    <div
      className={cn(
        "flex h-10 items-center rounded-xl border bg-card pr-1 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 dark:bg-input/30",
        invalid ? "border-destructive" : "border-input",
      )}
    >
      <input
        id={id}
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onValue(e.target.value.replace(/[^\d.]/g, ""))}
        aria-invalid={invalid || undefined}
        className="h-full min-w-0 flex-1 bg-transparent px-3 text-[14px] font-medium tabular-nums outline-none placeholder:font-normal placeholder:text-muted-foreground"
      />
      <Segmented
        label="Amount type"
        value={type}
        onChange={onType}
        options={[
          { value: "percentage", label: "%" },
          { value: "flat", label: "₹" },
        ]}
      />
    </div>
  );
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** "What this means" line, worked out on a sample ₹10,000 subscription. */
function EarningsPreview({ t }: { t: TermsState }) {
  const SAMPLE = 10000;
  const dv = Number(t.discountValue) || 0;
  const cv = Number(t.commissionValue) || 0;
  const discount = Math.min(SAMPLE, t.discountType === "percentage" ? (SAMPLE * Math.min(dv, 100)) / 100 : dv);
  const paid = SAMPLE - discount;
  const earn = (base: number, v: number) => (t.commissionType === "percentage" ? (base * Math.min(v, 100)) / 100 : v);
  const first = earn(paid, cv);
  const renewalRate = t.renewalCommissionValue.trim() ? Number(t.renewalCommissionValue) || 0 : cv;
  const renewal = earn(SAMPLE, renewalRate);
  return (
    <div className="mt-4 grid grid-cols-3 divide-x divide-border/70 rounded-xl bg-muted/50 text-center ring-1 ring-border/50">
      {[
        { label: "School pays", value: inr(paid), sub: discount > 0 ? `${inr(discount)} off ${inr(SAMPLE)}` : `on ${inr(SAMPLE)}` },
        { label: "Partner earns", value: inr(first), sub: "first payment" },
        { label: "Each renewal", value: t.commissionPlan === "lifetime" ? inr(renewal) : "₹0", sub: t.commissionPlan === "lifetime" ? `on ${inr(SAMPLE)}` : "not included" },
      ].map((c) => (
        <div key={c.label} className="min-w-0 px-2 py-2.5">
          <p className="truncate text-[11px] text-muted-foreground">{c.label}</p>
          <p className="font-heading text-[15px] font-bold text-foreground tabular-nums">{c.value}</p>
          <p className="truncate text-[10.5px] text-muted-foreground">{c.sub}</p>
        </div>
      ))}
    </div>
  );
}

/** Discount, commission (with plan), campaign, validity and usage limit, as two grouped blocks. */
export function CodeTermsFields({ value, onChange, errors, showCampaign = true }: { value: TermsState; onChange: (v: TermsState) => void; errors: Record<string, string>; showCampaign?: boolean }) {
  const set = <K extends keyof TermsState>(k: K, v: TermsState[K]) => onChange({ ...value, [k]: v });
  const unit = value.commissionType === "percentage" ? "%" : "₹";
  return (
    <div className="space-y-4">
      <FormBlock icon={Coins} title="Earnings & discount" description="What the school saves and what the partner earns.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="School discount" error={errors.discountValue} htmlFor="t-discount">
            <AmountField id="t-discount" type={value.discountType} value={value.discountValue} onType={(x) => set("discountType", x)} onValue={(x) => set("discountValue", x)} invalid={!!errors.discountValue} placeholder="0" />
          </FormField>
          <FormField label="Partner commission" error={errors.commissionValue} htmlFor="t-commission">
            <AmountField id="t-commission" type={value.commissionType} value={value.commissionValue} onType={(x) => set("commissionType", x)} onValue={(x) => set("commissionValue", x)} invalid={!!errors.commissionValue} placeholder="0" />
          </FormField>
        </div>

        <p className="mt-4 mb-1.5 text-[12.5px] font-semibold text-foreground/85">Commission is paid on</p>
        <div role="radiogroup" aria-label="Commission is paid on" className="grid gap-2 sm:grid-cols-2">
          {([
            ["first_payment", "First payment only", "One-time reward when the school first pays."],
            ["lifetime", "Lifetime", "First payment plus every renewal."],
          ] as const).map(([v, title, hint]) => {
            const on = value.commissionPlan === v;
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => set("commissionPlan", v)}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl p-3 text-left ring-1 transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "bg-primary/[0.06] ring-2 ring-primary" : "ring-border hover:ring-primary/40",
                )}
              >
                <span className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border", on ? "border-primary" : "border-muted-foreground/40")}>
                  {on && <span className="h-2 w-2 rounded-full bg-primary" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-foreground">{title}</span>
                  <span className="block text-[11.5px] text-muted-foreground">{hint}</span>
                </span>
              </button>
            );
          })}
        </div>

        {value.commissionPlan === "lifetime" && (
          <FormField label={`Renewal commission (${unit})`} error={errors.renewalCommissionValue} hint="Leave blank to use the same rate as the first payment." htmlFor="t-renewal" className="mt-4 sm:max-w-[calc(50%-0.5rem)]">
            <div className="relative">
              <Input id="t-renewal" inputMode="decimal" value={value.renewalCommissionValue} onChange={(e) => set("renewalCommissionValue", e.target.value.replace(/[^\d.]/g, ""))} placeholder={`Same as first (${value.commissionValue || 0}${unit})`} aria-invalid={!!errors.renewalCommissionValue} className={cn(fieldClass, "pr-9 tabular-nums")} />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px] text-muted-foreground">{unit}</span>
            </div>
          </FormField>
        )}

        <EarningsPreview t={value} />
      </FormBlock>

      <FormBlock icon={showCampaign ? Megaphone : CalendarClock} title={showCampaign ? "Campaign & limits" : "Validity & limits"} description="Optional. Leave as is for an open-ended code.">
        <div className="grid gap-4 sm:grid-cols-2">
          {showCampaign && (
            <FormField label="Campaign" htmlFor="t-campaign" className="sm:col-span-2">
              <CampaignSelect id="t-campaign" value={value.campaignId} onChange={(v) => set("campaignId", v)} />
            </FormField>
          )}
          <FormField label="Validity" error={errors.expiresAt} htmlFor={value.validity === "date" ? "t-expires" : undefined}>
            <div className="flex h-10 items-center gap-2">
              <Segmented
                label="Validity"
                value={value.validity}
                onChange={(v) => set("validity", v)}
                options={[
                  { value: "unlimited", label: "No expiry" },
                  { value: "date", label: "Until" },
                ]}
              />
              {value.validity === "date" && (
                <Input id="t-expires" type="date" value={value.expiresAt} min={new Date().toISOString().slice(0, 10)} onChange={(e) => set("expiresAt", e.target.value)} aria-label="Expiry date" aria-invalid={!!errors.expiresAt} className={cn(fieldClass, "flex-1")} />
              )}
            </div>
          </FormField>
          <FormField label="Maximum schools" error={errors.usageLimit} hint="How many schools can register with this code." htmlFor="t-limit">
            <div className="relative">
              <Input id="t-limit" inputMode="numeric" value={value.usageLimit} onChange={(e) => set("usageLimit", e.target.value.replace(/\D/g, ""))} placeholder="Unlimited" aria-invalid={!!errors.usageLimit} className={cn(fieldClass, "pr-9 tabular-nums")} />
              {!value.usageLimit && <InfinityIcon className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />}
            </div>
          </FormField>
        </div>
      </FormBlock>
    </div>
  );
}

// ---- Pickers ------------------------------------------------------------------------

interface MinimalPartner {
  _id: string;
  name: string;
  email: string;
  status: string;
}
interface MinimalCampaign {
  _id: string;
  name: string;
}

export function usePartnerOptions() {
  return useSaData<MinimalPartner[]>("/superadmin/partners/influencers?minimal=1");
}
export function useCampaignOptions() {
  return useSaData<MinimalCampaign[]>("/superadmin/partners/campaigns?minimal=1");
}

export function CampaignSelect({ id, value, onChange }: { id?: string; value: string; onChange: (v: string) => void }) {
  const { data } = useCampaignOptions();
  return (
    <Select value={value || "none"} onValueChange={(v) => onChange(!v || v === "none" ? "" : v)}>
      <SelectTrigger id={id} className={cn(fieldClass, "w-full")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">No campaign</SelectItem>
        {(data ?? []).map((c) => (
          <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function PartnerSelect({ id, value, onChange, allowNone = true }: { id?: string; value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  const { data } = usePartnerOptions();
  return (
    <Select value={value || "none"} onValueChange={(v) => onChange(!v || v === "none" ? "" : v)}>
      <SelectTrigger id={id} className={cn(fieldClass, "w-full")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {allowNone && <SelectItem value="none">Not assigned (general code)</SelectItem>}
        {(data ?? []).map((p) => (
          <SelectItem key={p._id} value={p._id}>
            {p.name}
            {p.status !== "active" ? " (inactive)" : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
