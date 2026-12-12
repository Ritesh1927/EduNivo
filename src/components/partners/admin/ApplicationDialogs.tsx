"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { BadgeCheck, Ban, Check, Copy, ExternalLink, Link2, Loader2, MessageSquareMore, NotebookPen, RefreshCw, Sparkles, TicketPercent } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatDate, saRequest } from "@/lib/superAdminApi";
import { PRIMARY_CTA } from "@/components/super-admin/ui";
import { Detail, PartnerStatus, PLATFORM_LABELS, useSaData } from "./kit";
import { CodeTermsFields, defaultTerms, fieldClass, FormBlock, FormField, termsPayload, validateTerms, type PartnerSettingsRecord, type TermsState } from "./forms";

// Application review: details panel + the Approve / Reject / Request info dialogs.

export interface ApplicationRecord {
  _id: string;
  applicationNo: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  state: string;
  city: string;
  primaryPlatform: string;
  socials: Record<"instagram" | "youtube" | "facebook" | "linkedin" | "website", string>;
  followers: number;
  averageViews: number;
  audienceType: string;
  promotionMethod: string;
  experience: string;
  monthlyReach: number;
  about?: string;
  payout: { upi: string; bankAccountName: string; bankAccountNumber: string; bankIfsc: string; bankName: string; pan: string; gst: string };
  status: string;
  infoRequests: { message: string; requestedAt: string; requestedByName: string; reply: string; repliedAt: string | null }[];
  internalNotes: string;
  rejectionReason: string;
  reviewedByName: string;
  reviewedAt: string | null;
  influencerId: string | null;
  createdAt: string;
}

export type ApplicationAction = "approve" | "reject" | "request_info";

const decidable = (status: string) => status === "pending" || status === "info_requested";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

const linkify = (v: string) => (/^https?:\/\//i.test(v) ? v : v.includes(".") ? `https://${v}` : null);

export function ApplicationSheet({ id, onClose, onAction }: { id: string | null; onClose: () => void; onAction: (action: ApplicationAction, app: ApplicationRecord) => void }) {
  const { data: app, loading, error, reload } = useSaData<ApplicationRecord>(id ? `/superadmin/partners/applications/${id}` : null);
  const show = app && app._id === id ? app : null;

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <div className="border-b border-border/60 px-6 pt-6 pb-4">
          <SheetTitle className="font-heading text-[18px] font-bold">{show?.fullName ?? "Application"}</SheetTitle>
          {show && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
              {show.applicationNo} · applied {formatDate(show.createdAt)} <PartnerStatus status={show.status} />
            </p>
          )}
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {!show ? (
            error && !loading ? (
              <div className="text-center">
                <p className="text-[13px] text-destructive">{error}</p>
                <Button variant="outline" className="mt-3 rounded-xl" onClick={reload}><RefreshCw /> Retry</Button>
              </div>
            ) : (
              [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)
            )
          ) : (
            <>
              <Section title="Contact">
                <dl className="grid grid-cols-2 gap-4">
                  <Detail label="Email" className="col-span-2">{show.email}</Detail>
                  <Detail label="Phone">{show.phone}</Detail>
                  <Detail label="Location" className="col-span-2">{[show.city, show.state, show.country].filter(Boolean).join(", ")}</Detail>
                </dl>
              </Section>
              <Section title="Audience">
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <Detail label="Main platform">{PLATFORM_LABELS[show.primaryPlatform]}</Detail>
                  <Detail label="Followers">{show.followers.toLocaleString("en-IN")}</Detail>
                  <Detail label="Audience">{show.audienceType}</Detail>
                  {/* Asked by the original, longer form only: shown when present. */}
                  {show.averageViews > 0 && <Detail label="Average views">{show.averageViews.toLocaleString("en-IN")}</Detail>}
                  {show.monthlyReach > 0 && <Detail label="Monthly reach">{show.monthlyReach.toLocaleString("en-IN")}</Detail>}
                  {show.experience && <Detail label="Experience">{show.experience}</Detail>}
                  {show.promotionMethod && <Detail label="Promotion method" className="col-span-2 sm:col-span-3">{show.promotionMethod}</Detail>}
                </dl>
                <ul className="space-y-1.5">
                  {Object.entries(show.socials).filter(([, v]) => v).map(([k, v]) => {
                    const href = linkify(v);
                    return (
                      <li key={k} className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2 text-[13px]">
                        <span className="font-medium text-muted-foreground">{PLATFORM_LABELS[k] ?? k}</span>
                        {href ? (
                          <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-w-0 items-center gap-1 truncate font-semibold text-primary hover:underline">
                            <span className="truncate">{v}</span> <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
                        ) : (
                          <span className="truncate font-semibold">{v}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Section>
              {show.about && (
                <Section title="About their content">
                  <p className="rounded-xl bg-muted/50 px-3.5 py-3 text-[13.5px] whitespace-pre-wrap">{show.about}</p>
                </Section>
              )}
              {Object.values(show.payout ?? {}).some(Boolean) && (
              <Section title="Payout details">
                <dl className="grid grid-cols-2 gap-4">
                  <Detail label="UPI">{show.payout.upi}</Detail>
                  <Detail label="Bank">{show.payout.bankName}</Detail>
                  <Detail label="Account">{show.payout.bankAccountNumber ? `•••• ${show.payout.bankAccountNumber.slice(-4)}` : ""}</Detail>
                  <Detail label="IFSC">{show.payout.bankIfsc}</Detail>
                  <Detail label="PAN">{show.payout.pan}</Detail>
                  <Detail label="GST">{show.payout.gst}</Detail>
                </dl>
              </Section>
              )}
              {show.infoRequests.length > 0 && (
                <Section title="Questions & replies">
                  <ol className="space-y-3">
                    {show.infoRequests.map((q, i) => (
                      <li key={i} className="rounded-xl p-3 ring-1 ring-border/70">
                        <p className="text-[12px] text-muted-foreground">{q.requestedByName} asked · {formatDate(q.requestedAt)}</p>
                        <p className="mt-1 text-[13px] whitespace-pre-wrap">{q.message}</p>
                        {q.reply ? (
                          <div className="mt-2 rounded-lg bg-primary/[0.06] p-2.5">
                            <p className="text-[12px] font-semibold text-primary">Applicant replied · {formatDate(q.repliedAt)}</p>
                            <p className="mt-0.5 text-[13px] whitespace-pre-wrap">{q.reply}</p>
                          </div>
                        ) : (
                          <p className="mt-2 text-[12px] font-medium text-warning">Waiting for a reply</p>
                        )}
                      </li>
                    ))}
                  </ol>
                </Section>
              )}
              {(show.reviewedByName || show.internalNotes || show.rejectionReason) && (
                <Section title="Decision">
                  <dl className="grid grid-cols-2 gap-4">
                    <Detail label="Reviewed by">{show.reviewedByName}</Detail>
                    <Detail label="On">{formatDate(show.reviewedAt)}</Detail>
                    {show.rejectionReason && <Detail label="Reason given" className="col-span-2">{show.rejectionReason}</Detail>}
                    {show.internalNotes && <Detail label="Internal notes" className="col-span-2">{show.internalNotes}</Detail>}
                  </dl>
                </Section>
              )}
            </>
          )}
        </div>

        {show && decidable(show.status) && (
          <div className="grid grid-cols-3 gap-2 border-t border-border/60 bg-muted/30 px-6 py-4 max-lg:pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <Button variant="outline" className="rounded-xl" onClick={() => onAction("request_info", show)}><MessageSquareMore /> <span className="max-sm:sr-only">Ask</span></Button>
            <Button variant="outline" className="rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => onAction("reject", show)}><Ban /> Reject</Button>
            <Button className={PRIMARY_CTA} onClick={() => onAction("approve", show)}><Check /> Approve</Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function suggestCode(name: string): string {
  const base = name.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 8) || "PARTNER";
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const rand = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => chars[n % chars.length]).join("");
  return `${base}${rand}`;
}

export function ApproveDialog({ app, onClose, onDone }: { app: { _id: string; fullName: string; email?: string } | null; onClose: () => void; onDone: () => void }) {
  const { data: settings } = useSaData<PartnerSettingsRecord>("/superadmin/partners/settings");
  const [code, setCode] = useState("");
  const [terms, setTerms] = useState<TermsState>(() => defaultTerms(null));
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ code: string; referralLink: string; email: string; temporaryPassword: string } | null>(null);

  // Fresh form each time a different application is opened (and once settings arrive).
  const [prev, setPrev] = useState<{ id: string | null; settings: boolean }>({ id: null, settings: false });
  if (app && (prev.id !== app._id || (!prev.settings && settings))) {
    setPrev({ id: app._id, settings: !!settings });
    if (prev.id !== app._id) {
      setCode(suggestCode(app.fullName));
      setNotes("");
      setErrors({});
      setResult(null);
    }
    setTerms(defaultTerms(settings));
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!app) return;
    const next = validateTerms(terms);
    if (!/^[A-Z0-9][A-Z0-9_-]{2,23}$/.test(code)) next.code = "3–24 letters, numbers, - or _.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const json = await saRequest<{ data: { code: string; referralLink: string; email: string; temporaryPassword: string } }>(`/superadmin/partners/applications/${app._id}`, {
        method: "POST",
        body: { action: "approve", approval: { code, ...termsPayload(terms), internalNotes: notes } },
      });
      setResult(json.data);
      toast.success(`${app.fullName} is now a partner`, { description: "Login details were emailed to them." });
      onDone();
    } catch (err) {
      toast.error("Couldn't approve", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.error("Couldn't copy", { description: text });
    }
  };

  return (
    <Dialog open={!!app} onOpenChange={(o) => !o && !saving && onClose()}>
      {/* Fixed header + footer, scrolling body: the actions are always in view. */}
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[720px] max-lg:max-h-[92vh] max-lg:overflow-hidden max-lg:pb-0">
        <header className="flex items-start gap-3.5 border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-success/12 text-success ring-1 ring-success/20">
            <BadgeCheck className="h-5.5 w-5.5" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="truncate font-heading text-[18px] font-bold tracking-tight">Approve {app?.fullName}</DialogTitle>
            <DialogDescription className="mt-0.5 text-[12.5px] leading-snug">
              Creates their partner account, wallet, promo code and referral link{app?.email ? <>, then emails the login details to <b className="font-semibold text-foreground">{app.email}</b></> : ", then emails their login details"}.
            </DialogDescription>
          </div>
        </header>

        {result ? (
          <div className="overflow-y-auto px-5 py-6 sm:px-6">
            <div className="flex flex-col items-center text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-success/12 text-success ring-8 ring-success/[0.06]">
                <Check className="h-7 w-7" strokeWidth={2.5} />
              </span>
              <p className="mt-4 font-heading text-[18px] font-bold">{app?.fullName} is now a partner</p>
              <p className="mt-1 text-[13px] text-muted-foreground">Their dashboard is live and the welcome email is on its way.</p>
            </div>
            <div className="mt-6 space-y-2.5">
              {[
                { label: "Partner Portal login", value: result.email, mono: true },
                { label: "Temporary password", value: result.temporaryPassword, mono: true },
                { label: "Promo code", value: result.code, mono: false },
                { label: "Referral link", value: result.referralLink, mono: true },
              ].map((r) => (
                <div key={r.label} className="flex items-center gap-3 rounded-xl bg-muted/50 px-4 py-3 ring-1 ring-border/60">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] font-medium text-muted-foreground">{r.label}</p>
                    <p className={cn("truncate text-foreground", r.mono ? "font-mono text-[12.5px]" : "font-heading text-[17px] font-bold tracking-wider")}>{r.value}</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="shrink-0 rounded-lg" onClick={() => copy(r.value, r.label)}>
                    <Copy /> Copy
                  </Button>
                </div>
              ))}
            </div>
            <p className="mt-3 rounded-xl bg-warning/10 px-3.5 py-2.5 text-[12.5px] text-foreground/80 ring-1 ring-warning/25">
              The password is shown only once. It was also emailed to the partner, who must change it at first sign-in at <b className="font-semibold">/partner/login</b>.
            </p>
            <div className="mt-6 flex justify-end">
              <Button className={cn(PRIMARY_CTA, "h-10 px-6")} onClick={onClose}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-muted/30 px-5 py-5 sm:px-6">
              <FormBlock icon={TicketPercent} title="Promo code & referral link" description="Shared publicly in their link, so it can't be changed later.">
                <FormField label="Promo code" error={errors.code} htmlFor="ap-code">
                  <div className="flex gap-2">
                    <Input
                      id="ap-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24))}
                      aria-invalid={!!errors.code}
                      className={cn(fieldClass, "font-heading text-[15px] font-bold tracking-[0.08em]")}
                    />
                    <Button type="button" variant="outline" className="h-10 shrink-0 rounded-xl" onClick={() => app && setCode(suggestCode(app.fullName))}>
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

              <FormBlock icon={NotebookPen} title="Internal notes" description="Only Super Admins can see these.">
                <Textarea id="ap-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000} placeholder="e.g. Strong teacher audience; fast-track onboarding." className="rounded-xl" aria-label="Internal notes" />
              </FormBlock>
            </div>

            <footer className="flex items-center justify-end gap-2 border-t border-border/60 bg-card px-5 py-3.5 sm:px-6 max-lg:pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
              <Button type="button" variant="ghost" className="h-10 rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
              <Button type="submit" className={cn(PRIMARY_CTA, "h-10 px-5")} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : <Check />} Approve & create account
              </Button>
            </footer>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Reject (optional reason emailed) or Request info (question emailed). */
export function ReviewMessageDialog({ target, onClose, onDone }: { target: { app: { _id: string; fullName: string }; action: "reject" | "request_info" } | null; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [prevKey, setPrevKey] = useState<string | null>(null);
  const key = target ? `${target.app._id}:${target.action}` : null;
  if (key !== prevKey) {
    setPrevKey(key);
    setText("");
  }
  const reject = target?.action === "reject";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    if (!reject && text.trim().length < 5) {
      toast.error("Write your question for the applicant.");
      return;
    }
    setSaving(true);
    try {
      await saRequest(`/superadmin/partners/applications/${target.app._id}`, { method: "POST", body: reject ? { action: "reject", reason: text } : { action: "request_info", message: text } });
      toast.success(reject ? "Application rejected" : "Question sent", { description: reject ? "The applicant was notified by email." : "They'll get an email with a link to reply." });
      onDone();
      onClose();
    } catch (err) {
      toast.error("Couldn't update the application", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="font-heading text-[17px] font-bold">{reject ? `Reject ${target?.app.fullName}?` : "Request more information"}</DialogTitle>
        <DialogDescription className="text-[12.5px]">
          {reject ? "They'll get a polite email. The reason below is included if you add one." : `Your question is emailed to ${target?.app.fullName} with a link to reply. The application stays open.`}
        </DialogDescription>
        <form onSubmit={submit} className="space-y-4">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            maxLength={reject ? 1000 : 2000}
            placeholder={reject ? "Reason (optional), e.g. audience is outside education" : "e.g. Please share a link to a recent post about schools."}
            className="rounded-xl"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" className={cn("rounded-xl", reject ? "bg-destructive text-white hover:bg-destructive/90" : PRIMARY_CTA)} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} {reject ? "Reject application" : "Send question"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
