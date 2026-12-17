"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { BadgeIndianRupee, CalendarPlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS, formatMoney, type PaymentMethod } from "@/lib/subscriptions/options";
import { PRIMARY_CTA } from "@/components/super-admin/ui";
import { FormField, fieldClass } from "@/components/partners/admin/forms";
import { dateInput } from "@/components/subscriptions/shared/status";

// Small, reusable dialogs for money and state changes. Each one validates
// its own fields and hands a clean payload to onSubmit; the caller does the
// request and closes the dialog on success.

function Shell({ open, onOpenChange, busy, icon, tone = "primary", title, description, children }: { open: boolean; onOpenChange: (o: boolean) => void; busy: boolean; icon: ReactNode; tone?: "primary" | "danger"; title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="gap-0 p-0 sm:max-w-[480px]">
        <header className="flex items-start gap-3.5 border-b border-border/60 px-5 pt-5 pb-4 pr-12">
          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1", tone === "danger" ? "bg-destructive/10 text-destructive ring-destructive/20" : "bg-primary/10 text-primary ring-primary/20")}>{icon}</span>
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

function Footer({ busy, onCancel, label, tone = "primary" }: { busy: boolean; onCancel: () => void; label: string; tone?: "primary" | "danger" }) {
  return (
    <footer className="flex justify-end gap-2 border-t border-border/60 bg-muted/30 px-5 py-3.5">
      <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={onCancel} disabled={busy}>Cancel</Button>
      <Button type="submit" variant={tone === "danger" ? "destructive" : "default"} className={cn("h-10 rounded-xl px-5", tone === "primary" && PRIMARY_CTA)} disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {label}
      </Button>
    </footer>
  );
}

export const OFFLINE_METHODS = PAYMENT_METHODS.filter((m) => m !== "razorpay") as Exclude<PaymentMethod, "razorpay">[];

export function MethodSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: Exclude<PaymentMethod, "razorpay">) => void }) {
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v as Exclude<PaymentMethod, "razorpay">)}>
      <SelectTrigger id={id} className={cn(fieldClass, "w-full")}><SelectValue /></SelectTrigger>
      <SelectContent>
        {OFFLINE_METHODS.map((m) => <SelectItem key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Record an offline payment (bank transfer, UPI, cheque...) against an order or invoice. */
export function RecordPaymentDialog({ open, onOpenChange, title, amount, note, onSubmit }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; amount: number; note?: string; onSubmit: (p: { method: Exclude<PaymentMethod, "razorpay">; reference: string }) => Promise<void> }) {
  const [method, setMethod] = useState<Exclude<PaymentMethod, "razorpay">>("bank_transfer");
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (reference.trim().length < 2) return setError("Enter the UTR, cheque number or receipt reference.");
    setBusy(true);
    try {
      await onSubmit({ method, reference: reference.trim() });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell open={open} onOpenChange={onOpenChange} busy={busy} icon={<BadgeIndianRupee className="h-5 w-5" />} title={title} description={<>Amount: <b className="text-foreground">{formatMoney(amount, { decimals: true })}</b>{note ? ` · ${note}` : ""}</>}>
      <form onSubmit={submit} noValidate>
        <div className="grid gap-4 px-5 py-5 sm:grid-cols-2">
          <FormField label="Paid by" htmlFor="rp-method"><MethodSelect id="rp-method" value={method} onChange={setMethod} /></FormField>
          <FormField label="Reference" htmlFor="rp-ref" error={error}>
            <Input id="rp-ref" value={reference} maxLength={80} aria-invalid={!!error} onChange={(e) => { setReference(e.target.value); setError(""); }} className={fieldClass} placeholder="UTR / cheque no." />
          </FormField>
        </div>
        <Footer busy={busy} onCancel={() => onOpenChange(false)} label="Record payment" />
      </form>
    </Shell>
  );
}

/** Anything that needs a short reason: cancel, refund, void, revoke, suspend. */
export function ReasonDialog({ open, onOpenChange, title, description, label, placeholder, tone = "danger", onSubmit }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; label: string; placeholder?: string; tone?: "primary" | "danger"; onSubmit: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return setError("Give a short reason (at least 3 characters).");
    setBusy(true);
    try {
      await onSubmit(reason.trim());
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell open={open} onOpenChange={onOpenChange} busy={busy} tone={tone} icon={<X className="h-5 w-5" />} title={title} description={description}>
      <form onSubmit={submit} noValidate>
        <div className="px-5 py-5">
          <FormField label="Reason" htmlFor="rs-reason" error={error} hint="Saved in the history and shown to the school where relevant.">
            <Textarea id="rs-reason" value={reason} maxLength={300} rows={3} aria-invalid={!!error} placeholder={placeholder} onChange={(e) => { setReason(e.target.value); setError(""); }} className="rounded-xl" />
          </FormField>
        </div>
        <Footer busy={busy} onCancel={() => onOpenChange(false)} label={label} tone={tone} />
      </form>
    </Shell>
  );
}

/** New end date for a license (or none = no end date). */
export function ExtendLicenseDialog({ open, onOpenChange, current, featureName, onSubmit }: { open: boolean; onOpenChange: (o: boolean) => void; current: string | null; featureName: string; onSubmit: (endDate: string | null) => Promise<void> }) {
  // Snapshot "now" once on mount (Date.now() during render is impure).
  const [now] = useState(() => Date.now());
  const tomorrow = dateInput(new Date(now + 86_400_000));
  const [noEnd, setNoEnd] = useState(!current);
  const [date, setDate] = useState(() => (current && new Date(current).getTime() > now ? dateInput(current) : dateInput(new Date(now + 30 * 86_400_000))));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!noEnd && (!date || date < tomorrow)) return setError("Choose a date from tomorrow onwards.");
    setBusy(true);
    try {
      await onSubmit(noEnd ? null : new Date(`${date}T23:59:59+05:30`).toISOString());
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell open={open} onOpenChange={onOpenChange} busy={busy} icon={<CalendarPlus className="h-5 w-5" />} title={`Extend ${featureName}`} description="Set a new end date for this license.">
      <form onSubmit={submit} noValidate>
        <div className="space-y-4 px-5 py-5">
          <div className="flex items-center justify-between rounded-xl bg-muted/50 p-3 ring-1 ring-border/60">
            <span className="text-[13px] font-medium">No end date</span>
            <Switch checked={noEnd} onCheckedChange={setNoEnd} aria-label="No end date" />
          </div>
          {!noEnd && (
            <FormField label="Active until" htmlFor="ex-date" error={error}>
              <Input id="ex-date" type="date" min={tomorrow} value={date} aria-invalid={!!error} onChange={(e) => { setDate(e.target.value); setError(""); }} className={fieldClass} />
            </FormField>
          )}
        </div>
        <Footer busy={busy} onCancel={() => onOpenChange(false)} label="Save end date" />
      </form>
    </Shell>
  );
}
