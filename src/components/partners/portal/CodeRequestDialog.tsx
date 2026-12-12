"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, CircleCheck, Info, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { partnerRequest } from "@/lib/partners/portalClient";
import { CODE_REQUEST_TYPES, PLATFORM_OPTIONS, type CodeRequestType } from "@/lib/partners/options";
import { CODE_REQUEST_META } from "@/components/partners/shared/codeRequestMeta";
import { PField, PSelect, PUBLIC_INPUT } from "@/components/partners/public/fields";
import { PLATFORM_ICONS } from "@/components/partners/public/optionIcons";

// Partner Portal: ask EduNivo for an extra promo code. Step 1 picks the
// kind of code, step 2 collects only the details that kind needs.

interface Form {
  preferredCode: string;
  platform: string;
  eventName: string;
  eventDate: string;
  discountPercent: string;
  validUntil: string;
  expectedSchools: string;
  message: string;
}
const EMPTY: Form = { preferredCode: "", platform: "", eventName: "", eventDate: "", discountPercent: "", validUntil: "", expectedSchools: "", message: "" };

const PLACEHOLDER: Record<CodeRequestType, string> = {
  channel: "e.g. I'm starting a YouTube series for school owners and want a separate code in the video descriptions to track it.",
  event: "e.g. I'm hosting a webinar for 200 principals on digital school management.",
  seasonal: "e.g. An admission-season offer I'll promote through April.",
  group: "e.g. I'm talking to a trust that runs 6 CBSE schools in Pune.",
  vanity: "e.g. A short code is easier for my audience to remember in reels.",
  other: "Tell us what you need and how you'll use it.",
};

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const endOfDay = (v: string) => (v ? new Date(`${v}T23:59:59`).toISOString() : null);

function validate(type: CodeRequestType, f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (f.preferredCode && !/^[A-Z0-9][A-Z0-9_-]{2,23}$/.test(f.preferredCode)) e.preferredCode = "3–24 letters, numbers, - or _.";
  if (type === "vanity" && !f.preferredCode) e.preferredCode = "Enter the code you'd like.";
  if (type === "channel" && !f.platform) e.platform = "Choose the platform.";
  if (type === "event" && f.eventName.trim().length < 3) e.eventName = "Name the event.";
  if (type === "seasonal" && !f.validUntil) e.validUntil = "Choose when the offer ends.";
  if (type === "group" && !(Number.isInteger(Number(f.expectedSchools)) && Number(f.expectedSchools) >= 1)) e.expectedSchools = "How many schools are in the group?";
  if (f.discountPercent && !(Number(f.discountPercent) >= 0 && Number(f.discountPercent) <= 100)) e.discountPercent = "Between 0 and 100.";
  if (f.message.trim().length < 10) e.message = "Tell us how you'll use this code (at least 10 characters).";
  return e;
}

export function CodeRequestDialog({ open, onClose, onSent, blocked }: { open: boolean; onClose: () => void; onSent: () => void; blocked?: string }) {
  const [type, setType] = useState<CodeRequestType | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  // Start fresh every time the dialog opens.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setType(null);
      setStep(1);
      setForm(EMPTY);
      setErrors({});
      setSent(null);
    }
  }

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!type) return;
    const next = validate(type, form);
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setSaving(true);
    try {
      const json = await partnerRequest<{ data: { requestNo: string } }>("/partners/me/code-requests", {
        method: "POST",
        body: {
          type,
          preferredCode: form.preferredCode,
          platform: type === "channel" ? form.platform : "",
          eventName: type === "event" ? form.eventName.trim() : "",
          eventDate: type === "event" ? endOfDay(form.eventDate) : null,
          discountPercent: form.discountPercent === "" ? null : Number(form.discountPercent),
          validUntil: endOfDay(form.validUntil),
          expectedSchools: type === "group" && form.expectedSchools ? Number(form.expectedSchools) : null,
          message: form.message.trim(),
        },
      });
      setSent(json.data.requestNo);
      onSent();
    } catch (err) {
      const message = err instanceof Error ? err.message : undefined;
      if (message?.includes("already taken")) setErrors((x) => ({ ...x, preferredCode: message }));
      toast.error("Couldn't send your request", { description: message });
    } finally {
      setSaving(false);
    }
  };

  const meta = type ? CODE_REQUEST_META[type] : null;
  const input = (k: keyof Form, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input id={`rq-${k}`} value={form[k]} onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k]} className={PUBLIC_INPUT} {...props} />
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-[640px] max-lg:max-h-[92vh] max-lg:overflow-hidden max-lg:pb-0">
        {sent ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 ring-8 ring-emerald-500/[0.06]">
              <CircleCheck className="h-8 w-8" />
            </span>
            <DialogTitle className="mt-5 font-heading text-[20px] font-extrabold tracking-tight">Request sent</DialogTitle>
            <DialogDescription className="mt-1.5 max-w-sm text-[13.5px]">
              <b className="font-semibold text-foreground">{sent}</b> is with the EduNivo team. You&apos;ll get an email and a notification as soon as it&apos;s reviewed.
            </DialogDescription>
            <Button className="mt-7 h-11 rounded-xl px-8 font-semibold" onClick={onClose}>Done</Button>
          </div>
        ) : (
          <>
            <header className="border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
              <div className="flex items-center gap-2 text-[11.5px] font-semibold text-muted-foreground">
                <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[10.5px]", step === 1 ? "bg-primary text-white" : "bg-emerald-500 text-white")}>{step === 1 ? "1" : <Check className="h-3 w-3" strokeWidth={3} />}</span>
                Choose a type
                <span className="h-px w-6 bg-border" aria-hidden />
                <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[10.5px]", step === 2 ? "bg-primary text-white" : "bg-muted text-muted-foreground")}>2</span>
                Add details
              </div>
              <DialogTitle className="mt-3 font-heading text-[19px] font-extrabold tracking-tight">{step === 1 ? "What kind of code do you need?" : meta?.label}</DialogTitle>
              <DialogDescription className="mt-0.5 text-[12.5px]">
                {step === 1 ? "EduNivo reviews every request and sets the final discount and commission." : meta?.description}
              </DialogDescription>
            </header>

            {step === 1 ? (
              <>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                  {blocked && (
                    <p className="mb-4 flex gap-2 rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-[12.5px] text-amber-800 ring-1 ring-amber-500/25">
                      <Info className="mt-0.5 h-4 w-4 shrink-0" /> {blocked}
                    </p>
                  )}
                  <div role="radiogroup" aria-label="Kind of code" className="grid gap-2.5 sm:grid-cols-2">
                    {CODE_REQUEST_TYPES.map((t) => {
                      const m = CODE_REQUEST_META[t];
                      const active = type === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-type={t}
                          onClick={() => setType(t)}
                          className={cn(
                            "group relative flex items-start gap-3 rounded-2xl p-3.5 text-left ring-1 transition-all focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
                            active ? "bg-primary/[0.05] ring-2 ring-primary" : "bg-card ring-border/80 hover:-translate-y-0.5 hover:ring-primary/40 hover:shadow-[0_12px_24px_-18px_rgba(55,48,163,0.5)]",
                          )}
                        >
                          <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1", m.tint)}><m.icon className="h-5 w-5" /></span>
                          <span className="min-w-0 pr-5">
                            <span className="block font-heading text-[14px] font-bold text-foreground">{m.label}</span>
                            <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">{m.description}</span>
                          </span>
                          <span className={cn("absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-full ring-1 transition-colors", active ? "bg-primary text-white ring-primary" : "ring-border")}>
                            {active && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <footer className="flex items-center justify-end gap-2 border-t border-border/60 bg-card px-5 py-3.5 sm:px-6 max-lg:pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
                  <Button type="button" variant="ghost" className="h-10 rounded-xl" onClick={onClose}>Cancel</Button>
                  <Button type="button" className="h-10 rounded-xl px-5 font-semibold" disabled={!type || !!blocked} onClick={() => setStep(2)}>
                    Continue <ArrowRight />
                  </Button>
                </footer>
              </>
            ) : (
              type && (
                <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
                  <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
                    {type === "channel" && (
                      <PField id="rq-platform" label="Platform" error={errors.platform}>
                        <PSelect id="rq-platform" value={form.platform} onChange={(v) => set("platform", v)} options={PLATFORM_OPTIONS} placeholder="Choose the platform" invalid={!!errors.platform} icons={PLATFORM_ICONS} />
                      </PField>
                    )}
                    {type === "event" && (
                      <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
                        <PField id="rq-eventName" label="Event name" error={errors.eventName}>{input("eventName", { placeholder: "e.g. Smart Schools Webinar", maxLength: 120 })}</PField>
                        <PField id="rq-eventDate" label="Event date" optional error={errors.eventDate}>{input("eventDate", { type: "date", min: todayLocal() })}</PField>
                      </div>
                    )}
                    {type === "group" && (
                      <PField id="rq-expectedSchools" label="Schools in the group" error={errors.expectedSchools} hint="The code can be used this many times.">
                        {input("expectedSchools", { type: "number", min: 1, max: 10000, inputMode: "numeric", placeholder: "e.g. 6" })}
                      </PField>
                    )}

                    <PField
                      id="rq-preferredCode"
                      label="Code you'd like"
                      optional={type !== "vanity"}
                      error={errors.preferredCode}
                      hint="3–24 letters or numbers. Leave blank and we'll create one for you."
                    >
                      <input
                        id="rq-preferredCode"
                        value={form.preferredCode}
                        onChange={(e) => set("preferredCode", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24))}
                        aria-invalid={!!errors.preferredCode}
                        placeholder="e.g. PRIYA50"
                        className={cn(PUBLIC_INPUT, "font-heading font-bold tracking-[0.08em] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal")}
                      />
                    </PField>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <PField id="rq-discountPercent" label="Discount for schools (%)" optional error={errors.discountPercent} hint="What you'd like schools to get.">
                        {input("discountPercent", { type: "number", min: 0, max: 100, inputMode: "decimal", placeholder: "e.g. 15" })}
                      </PField>
                      <PField id="rq-validUntil" label={type === "seasonal" ? "Offer ends on" : "Valid until"} optional={type !== "seasonal"} error={errors.validUntil}>
                        {input("validUntil", { type: "date", min: todayLocal() })}
                      </PField>
                    </div>

                    <PField id="rq-message" label="How will you use this code?" error={errors.message}>
                      <textarea
                        id="rq-message"
                        value={form.message}
                        onChange={(e) => set("message", e.target.value)}
                        aria-invalid={!!errors.message}
                        rows={4}
                        maxLength={1000}
                        placeholder={PLACEHOLDER[type]}
                        className={cn(PUBLIC_INPUT, "h-auto resize-none py-3 leading-relaxed")}
                      />
                      <span className="block text-right text-[11px] text-muted-foreground tabular-nums">{form.message.length}/1000</span>
                    </PField>

                    <p className="flex gap-2.5 rounded-xl bg-primary/[0.05] px-3.5 py-3 text-[12.5px] leading-relaxed text-foreground/80 ring-1 ring-primary/10">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      EduNivo sets the final discount, commission and validity. Your current codes keep working while this is reviewed.
                    </p>
                  </div>
                  <footer className="flex items-center justify-between gap-2 border-t border-border/60 bg-card px-5 py-3.5 sm:px-6 max-lg:pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
                    <Button type="button" variant="ghost" className="h-10 rounded-xl" onClick={() => setStep(1)} disabled={saving}><ArrowLeft /> Back</Button>
                    <Button type="submit" className="h-10 rounded-xl bg-gradient-to-r from-primary to-[#8d61f5] px-5 font-semibold text-white shadow-[0_10px_24px_-12px_rgba(80,72,229,0.8)] hover:opacity-95" disabled={saving}>
                      {saving ? <Loader2 className="animate-spin" /> : <Send />} Send request
                    </Button>
                  </footer>
                </form>
              )
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
