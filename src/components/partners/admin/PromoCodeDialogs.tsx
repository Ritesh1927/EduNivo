"use client";

import { useState, type FormEvent } from "react";
import { CalendarClock, Copy, Layers, Loader2, NotebookPen, Plus, TicketPercent } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { saRequest } from "@/lib/superAdminApi";
import { PRIMARY_CTA } from "@/components/super-admin/ui";
import { useSaData } from "./kit";
import {
  CodeTermsFields, defaultTerms, fieldClass, FormBlock, FormField, PartnerSelect, termsFromCode, termsPayload, validateTerms, type PartnerSettingsRecord, type TermsState,
} from "./forms";
import { cn } from "@/lib/utils";

export interface PromoCodeRecord {
  _id: string;
  code: string;
  influencer: { _id: string; name: string } | null;
  campaign: { _id: string; name: string } | null;
  discountType: "flat" | "percentage";
  discountValue: number;
  commissionType: "flat" | "percentage";
  commissionValue: number;
  commissionPlan: "first_payment" | "lifetime";
  renewalCommissionValue: number | null;
  usageLimit: number | null;
  usedCount: number;
  expiresAt: string | null;
  status: string;
  effectiveStatus: string;
  notes: string;
  createdByName: string;
  createdAt: string;
}

const CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,23}$/;

function Hero({ icon: Icon, title, description }: { icon: typeof Plus; title: string; description: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
      <div>
        <DialogTitle className="font-heading text-[17px] font-bold">{title}</DialogTitle>
        <DialogDescription className="text-[12.5px]">{description}</DialogDescription>
      </div>
    </div>
  );
}

export type PromoDialogState = { mode: "create"; influencerId?: string } | { mode: "bulk" } | { mode: "edit"; code: PromoCodeRecord } | null;

/** Create one code, bulk-create many, or edit an existing code's terms. */
export function PromoCodeDialog({ state, onClose, onSaved }: { state: PromoDialogState; onClose: () => void; onSaved: () => void }) {
  const { data: settings } = useSaData<PartnerSettingsRecord>("/superadmin/partners/settings");
  const [code, setCode] = useState("");
  const [prefix, setPrefix] = useState("");
  const [count, setCount] = useState("10");
  const [influencerId, setInfluencerId] = useState("");
  const [terms, setTerms] = useState<TermsState>(() => defaultTerms(null));
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [prev, setPrev] = useState<{ state: PromoDialogState; settings: boolean }>({ state: null, settings: false });
  if (state && (prev.state !== state || (!prev.settings && settings && state.mode !== "edit"))) {
    const fresh = prev.state !== state;
    setPrev({ state, settings: !!settings });
    if (state.mode === "edit") {
      setTerms(termsFromCode(state.code));
      setInfluencerId(state.code.influencer?._id ?? "");
      setNotes(state.code.notes ?? "");
    } else {
      setTerms(defaultTerms(settings));
      if (fresh) {
        setInfluencerId(state.mode === "create" ? state.influencerId ?? "" : "");
        setNotes("");
      }
    }
    if (fresh) {
      setCode("");
      setPrefix("");
      setCount("10");
      setErrors({});
    }
  }

  const mode = state?.mode;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!state) return;
    const next = validateTerms(terms);
    if (mode === "create" && code && !CODE_RE.test(code)) next.code = "3–24 letters, numbers, - or _.";
    if (mode === "bulk") {
      if (!/^[A-Z0-9]{2,12}$/.test(prefix)) next.prefix = "2–12 letters or numbers.";
      const n = Number(count);
      if (!(Number.isInteger(n) && n >= 2 && n <= 100)) next.count = "Between 2 and 100.";
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    const body = { influencerId: influencerId || null, ...termsPayload(terms), notes };
    setSaving(true);
    try {
      let message = "";
      if (state.mode === "edit") {
        message = (await saRequest(`/superadmin/partners/promo-codes/${state.code._id}`, { method: "PATCH", body: { action: "edit", data: body } })).message;
      } else if (state.mode === "bulk") {
        message = (await saRequest("/superadmin/partners/promo-codes", { method: "POST", body: { mode: "bulk", data: { ...body, prefix, count: Number(count) } } })).message;
      } else {
        message = (await saRequest("/superadmin/partners/promo-codes", { method: "POST", body: { mode: "single", data: { ...body, code } } })).message;
      }
      toast.success(message);
      onSaved();
      onClose();
    } catch (err) {
      toast.error("Couldn't save", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  const title = mode === "edit" ? `Edit ${state?.mode === "edit" ? state.code.code : ""}` : mode === "bulk" ? "Bulk create codes" : "Generate promo code";
  const description =
    mode === "edit"
      ? "New terms apply to schools registered from now on. Schools already referred keep the terms they joined with."
      : mode === "bulk"
        ? "Creates many codes with the same terms, e.g. for an event or a school group."
        : "Leave the code blank to generate one from the partner's name.";

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && !saving && onClose()}>
      {/* Fixed header + footer, scrolling body (same shell as the Approve dialog). */}
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[720px] max-lg:max-h-[92vh] max-lg:overflow-hidden max-lg:pb-0">
        <header className="border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
          <Hero icon={mode === "bulk" ? Layers : mode === "edit" ? TicketPercent : Plus} title={title} description={description} />
        </header>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-muted/30 px-5 py-5 sm:px-6">
            <FormBlock icon={mode === "bulk" ? Layers : TicketPercent} title={mode === "bulk" ? "Codes" : "Code & partner"} description={mode === "edit" ? "The code itself can't change; it lives in shared links." : "Who earns commission on these referrals."}>
              <div className="grid gap-4 sm:grid-cols-2">
                {mode === "create" && (
                  <FormField label="Code" error={errors.code} hint="Optional. Letters, numbers, - and _." htmlFor="pc-code">
                    <Input id="pc-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24))} placeholder="Auto-generate" className={cn(fieldClass, "font-heading font-bold tracking-[0.08em]")} />
                  </FormField>
                )}
                {mode === "bulk" && (
                  <>
                    <FormField label="Prefix" error={errors.prefix} hint="Each code is this prefix + 6 random characters." htmlFor="pc-prefix">
                      <Input id="pc-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))} placeholder="e.g. EXPO26" className={cn(fieldClass, "font-heading font-bold tracking-[0.08em]")} />
                    </FormField>
                    <FormField label="How many" error={errors.count} hint="Between 2 and 100." htmlFor="pc-count">
                      <Input id="pc-count" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))} className={cn(fieldClass, "tabular-nums")} />
                    </FormField>
                  </>
                )}
                <FormField label="Partner" htmlFor="pc-partner" className={mode === "create" ? "" : "sm:col-span-2"}>
                  <PartnerSelect id="pc-partner" value={influencerId} onChange={setInfluencerId} />
                </FormField>
              </div>
            </FormBlock>
            <CodeTermsFields value={terms} onChange={setTerms} errors={errors} />
            <FormBlock icon={NotebookPen} title="Notes" description="Internal, optional.">
              <Textarea id="pc-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} className="rounded-xl" aria-label="Notes" />
            </FormBlock>
          </div>
          <footer className="flex items-center justify-end gap-2 border-t border-border/60 bg-card px-5 py-3.5 sm:px-6 max-lg:pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
            <Button type="button" variant="ghost" className="h-10 rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" className={cn(PRIMARY_CTA, "h-10 px-5")} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} {mode === "edit" ? "Save changes" : mode === "bulk" ? `Create ${count || ""} codes` : "Create code"}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Renew: new expiry date or unlimited. */
export function RenewCodeDialog({ code, onClose, onSaved }: { code: PromoCodeRecord | null; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [prev, setPrev] = useState<PromoCodeRecord | null>(null);
  if (code !== prev) {
    setPrev(code);
    setDate("");
  }
  const save = async (expiresAt: string | null) => {
    if (!code) return;
    setSaving(true);
    try {
      const json = await saRequest(`/superadmin/partners/promo-codes/${code._id}`, { method: "PATCH", body: { action: "renew", expiresAt } });
      toast.success(json.message);
      onSaved();
      onClose();
    } catch (err) {
      toast.error("Couldn't renew", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={!!code} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <Hero icon={CalendarClock} title={`Renew ${code?.code ?? ""}`} description="Reactivates the code with a new expiry. Its usage count and partner stay the same." />
        <div className="space-y-4">
          <FormField label="New expiry date" htmlFor="rn-date">
            <Input id="rn-date" type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} className="h-10 rounded-xl" />
          </FormField>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => save(null)} disabled={saving}>Renew without expiry</Button>
            <Button className={PRIMARY_CTA} onClick={() => save(new Date(`${date}T23:59:59`).toISOString())} disabled={saving || !date}>
              {saving && <Loader2 className="animate-spin" />} Renew until date
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Duplicate: same terms, new code (typed or generated). */
export function DuplicateCodeDialog({ code, onClose, onSaved }: { code: PromoCodeRecord | null; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [prev, setPrev] = useState<PromoCodeRecord | null>(null);
  if (code !== prev) {
    setPrev(code);
    setText("");
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code) return;
    if (text && !CODE_RE.test(text)) {
      toast.error("Codes are 3–24 letters, numbers, - or _.");
      return;
    }
    setSaving(true);
    try {
      const json = await saRequest(`/superadmin/partners/promo-codes/${code._id}`, { method: "PATCH", body: { action: "duplicate", code: text } });
      toast.success(json.message);
      onSaved();
      onClose();
    } catch (err) {
      toast.error("Couldn't duplicate", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={!!code} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <Hero icon={Copy} title={`Duplicate ${code?.code ?? ""}`} description="Creates a new code with the same partner, campaign and terms, starting at zero uses." />
        <form onSubmit={submit} className="space-y-4">
          <FormField label="New code" hint="Leave blank to generate one." htmlFor="dup-code">
            <Input id="dup-code" value={text} onChange={(e) => setText(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24))} placeholder="Auto-generate" className="h-10 rounded-xl font-semibold tracking-wide" />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" className={PRIMARY_CTA} disabled={saving}>{saving && <Loader2 className="animate-spin" />} Duplicate</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
