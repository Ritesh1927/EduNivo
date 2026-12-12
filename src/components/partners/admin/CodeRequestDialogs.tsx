"use client";

import { useState, type FormEvent } from "react";
import { Check, Link2, Loader2, NotebookPen, Quote, Sparkles, TicketPercent, TicketPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatDate, saRequest } from "@/lib/superAdminApi";
import { PRIMARY_CTA } from "@/components/super-admin/ui";
import { CODE_REQUEST_META, requestFacts, type CodeRequestRecord } from "@/components/partners/shared/codeRequestMeta";
import { useSaData } from "./kit";
import { CodeTermsFields, defaultTerms, fieldClass, FormBlock, FormField, termsPayload, validateTerms, type PartnerSettingsRecord, type TermsState } from "./forms";

// Super Admin review of a partner's promo code request: approve (pick the
// code and its terms, prefilled from the request) or reject with a reason.

export type AdminCodeRequest = CodeRequestRecord & { influencerId: { _id: string; name: string; email: string; status: string } | null };

const CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,23}$/;
const PLATFORM_SUFFIX: Record<string, string> = { instagram: "IG", youtube: "YT", facebook: "FB", linkedin: "LI", website: "WEB" };
const TYPE_SUFFIX: Record<string, string> = { event: "EVT", seasonal: "OFFER", group: "GROUP" };

function randomChars(n: number): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => chars[x % chars.length]).join("");
}

/** e.g. Priya + YouTube -> PRIYAYT7K. */
function suggestFor(r: AdminCodeRequest): string {
  const first = (r.influencerId?.name ?? "").trim().split(/\s+/)[0] ?? "";
  const name = first.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 10) || "PARTNER";
  const suffix = r.type === "channel" ? PLATFORM_SUFFIX[r.platform] ?? "" : TYPE_SUFFIX[r.type] ?? "";
  return `${name}${suffix}${randomChars(suffix ? 2 : 4)}`.slice(0, 24);
}

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Start from the program defaults, then apply what the partner asked for. */
function termsFor(r: AdminCodeRequest, settings: PartnerSettingsRecord | null): TermsState {
  const t = defaultTerms(settings);
  if (r.discountPercent != null) {
    t.discountType = "percentage";
    t.discountValue = String(r.discountPercent);
  }
  // Event codes run for two weeks after the event unless the partner gave an end date.
  const until = r.validUntil ? new Date(r.validUntil) : r.type === "event" && r.eventDate ? new Date(new Date(r.eventDate).getTime() + 14 * 86_400_000) : null;
  if (until && until.getTime() > Date.now()) {
    t.validity = "date";
    t.expiresAt = localDay(until);
  }
  if (r.type === "group" && r.expectedSchools) t.usageLimit = String(r.expectedSchools);
  return t;
}

/** What the partner asked for, shown at the top of both dialogs. */
export function RequestSummary({ r }: { r: AdminCodeRequest }) {
  const meta = CODE_REQUEST_META[r.type];
  const facts = requestFacts(r);
  return (
    <div className="rounded-2xl bg-card p-4 ring-1 ring-border/70">
      <div className="flex items-start gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1", meta.tint)}><meta.icon className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-[14.5px] font-bold">{meta.label}</p>
          <p className="text-[12px] text-muted-foreground">
            {r.influencerId?.name ?? "Deleted partner"} · {r.requestNo} · {formatDate(r.createdAt)}
          </p>
        </div>
        {r.preferredCode && (
          <span className="shrink-0 rounded-lg bg-primary/8 px-2.5 py-1 font-heading text-[12.5px] font-bold tracking-wider text-primary ring-1 ring-primary/15" title="Code the partner asked for">
            {r.preferredCode}
          </span>
        )}
      </div>
      {facts.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {facts.map((f) => (
            <span key={f} className="rounded-full bg-muted px-2.5 py-0.5 text-[11.5px] font-medium text-foreground/80">{f}</span>
          ))}
        </div>
      )}
      <blockquote className="mt-3 flex gap-2 rounded-xl bg-muted/50 px-3 py-2.5 text-[12.5px] leading-relaxed text-foreground/85">
        <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="whitespace-pre-line">{r.message}</span>
      </blockquote>
    </div>
  );
}

export function ApproveCodeRequestDialog({ request, onClose, onDone }: { request: AdminCodeRequest | null; onClose: () => void; onDone: () => void }) {
  const { data: settings } = useSaData<PartnerSettingsRecord>("/superadmin/partners/settings");
  const [code, setCode] = useState("");
  const [terms, setTerms] = useState<TermsState>(() => defaultTerms(null));
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Fresh form for each request (and again once the program defaults arrive).
  const [prev, setPrev] = useState<{ id: string | null; settings: boolean }>({ id: null, settings: false });
  if (request && (prev.id !== request._id || (!prev.settings && settings))) {
    setPrev({ id: request._id, settings: !!settings });
    if (prev.id !== request._id) {
      setCode(request.preferredCode || suggestFor(request));
      setNotes("");
      setErrors({});
    }
    setTerms(termsFor(request, settings));
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!request) return;
    const next = validateTerms(terms);
    if (!CODE_RE.test(code)) next.code = "3–24 letters, numbers, - or _.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const json = await saRequest<{ data: { code: string } }>(`/superadmin/partners/code-requests/${request._id}`, {
        method: "PATCH",
        body: { action: "approve", approval: { code, ...termsPayload(terms), notes } },
      });
      toast.success(`${json.data.code} created`, { description: `${request.influencerId?.name ?? "The partner"} has been notified by email and in their portal.` });
      onDone();
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : undefined;
      if (message?.includes("already taken")) setErrors((x) => ({ ...x, code: message }));
      toast.error("Couldn't approve", { description: message });
    } finally {
      setSaving(false);
    }
  };

  const origin = typeof window === "undefined" ? "" : window.location.origin;

  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[720px] max-lg:max-h-[92vh] max-lg:overflow-hidden max-lg:pb-0">
        <header className="flex items-start gap-3.5 border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <TicketPlus className="h-5.5 w-5.5" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="truncate font-heading text-[18px] font-bold tracking-tight">Approve code request</DialogTitle>
            <DialogDescription className="mt-0.5 text-[12.5px] leading-snug">
              Creates a new promo code for <b className="font-semibold text-foreground">{request?.influencerId?.name ?? "the partner"}</b>. The terms below start from what they asked for; you have the final say.
            </DialogDescription>
          </div>
        </header>

        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-muted/30 px-5 py-5 sm:px-6">
            {request && <RequestSummary r={request} />}

            <FormBlock icon={TicketPercent} title="Promo code & referral link" description="Shared publicly in their link, so it can't be changed later.">
              <FormField label="Promo code" error={errors.code} htmlFor="cr-code">
                <div className="flex gap-2">
                  <Input
                    id="cr-code"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24));
                      setErrors((x) => ({ ...x, code: "" }));
                    }}
                    aria-invalid={!!errors.code}
                    className={cn(fieldClass, "font-heading text-[15px] font-bold tracking-[0.08em]")}
                  />
                  <Button type="button" variant="outline" className="h-10 shrink-0 rounded-xl" onClick={() => request && setCode(suggestFor(request))}>
                    <Sparkles /> <span className="max-sm:sr-only">Generate</span>
                  </Button>
                </div>
              </FormField>
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-[12px] text-muted-foreground">
                <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate font-mono">
                  {origin}/register?ref=<span className="font-semibold text-foreground">{code || "CODE"}</span>
                </span>
              </div>
            </FormBlock>

            <CodeTermsFields value={terms} onChange={setTerms} errors={errors} />

            <FormBlock icon={NotebookPen} title="Internal notes" description="Saved on the promo code. Only Super Admins can see these.">
              <Textarea id="cr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} placeholder="e.g. Approved for the March admissions webinar." className="rounded-xl" aria-label="Internal notes" />
            </FormBlock>
          </div>

          <footer className="flex items-center justify-end gap-2 border-t border-border/60 bg-card px-5 py-3.5 sm:px-6 max-lg:pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
            <Button type="button" variant="ghost" className="h-10 rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" className={cn(PRIMARY_CTA, "h-10 px-5")} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Check />} Approve & create code
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RejectCodeRequestDialog({ request, onClose, onDone }: { request: AdminCodeRequest | null; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [prev, setPrev] = useState<string | null>(null);
  if ((request?._id ?? null) !== prev) {
    setPrev(request?._id ?? null);
    setNote("");
    setError("");
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!request) return;
    if (note.trim().length < 3) return setError("Tell the partner why, so they can send a better request.");
    setSaving(true);
    try {
      await saRequest(`/superadmin/partners/code-requests/${request._id}`, { method: "PATCH", body: { action: "reject", note: note.trim() } });
      toast.success("Request rejected", { description: "The partner has been told why." });
      onDone();
      onClose();
    } catch (err) {
      toast.error("Couldn't reject", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="gap-0 p-0 sm:max-w-[520px]">
        <header className="flex items-start gap-3.5 border-b border-border/60 px-5 pt-5 pb-4 pr-12">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-destructive/10 text-destructive ring-1 ring-destructive/20"><X className="h-5 w-5" /></span>
          <div className="min-w-0">
            <DialogTitle className="font-heading text-[18px] font-bold tracking-tight">Reject code request</DialogTitle>
            <DialogDescription className="mt-0.5 text-[12.5px]">Your reason is emailed to the partner and shown in their portal.</DialogDescription>
          </div>
        </header>
        <form onSubmit={submit} noValidate>
          <div className="space-y-4 bg-muted/30 px-5 py-5">
            {request && <RequestSummary r={request} />}
            <FormField label="Reason" error={error} htmlFor="cr-reason">
              <Textarea
                id="cr-reason"
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setError("");
                }}
                rows={3}
                maxLength={500}
                aria-invalid={!!error}
                placeholder="e.g. Your current code already covers YouTube. Use that link in your video description."
                className="rounded-xl bg-card"
              />
            </FormField>
          </div>
          <footer className="flex justify-end gap-2 border-t border-border/60 px-5 py-3.5">
            <Button type="button" variant="ghost" className="h-10 rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="destructive" className="h-10 rounded-xl px-5" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <X />} Reject request
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}
