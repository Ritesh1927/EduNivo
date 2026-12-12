"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, Hourglass, Inbox, Loader2, TicketPercent, TicketPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { partnerRequest } from "@/lib/partners/portalClient";
import { timeAgo } from "@/lib/bugReports/client";
import { CODE_REQUEST_TYPES } from "@/lib/partners/options";
import { ErrorBlock } from "@/components/super-admin/ui";
import { PaginationBar, PartnerStatus, useSaData, usePagedList } from "@/components/partners/admin/kit";
import { CODE_REQUEST_META, requestFacts, type CodeRequestRecord } from "@/components/partners/shared/codeRequestMeta";
import type { PortalMe } from "@/components/partners/portal/types";
import { CodeTicket } from "@/components/partners/portal/CodeTicket";
import { CodeRequestDialog } from "@/components/partners/portal/CodeRequestDialog";
import { PageHeading, PORTAL_CARD, PortalPanel, SurfaceTexture, WALLET_SURFACE } from "@/components/partners/portal/ui";

// Partner Portal > Promo codes: every code the partner owns, plus requests
// for new kinds of code that a Super Admin approves.
export default function PartnerCodesPage() {
  return (
    <Suspense fallback={null}>
      <CodesView />
    </Suspense>
  );
}

function CodesView() {
  const params = useSearchParams();
  const router = useRouter();
  const me = useSaData<PortalMe>("/partners/me", partnerRequest);
  const [page, setPage] = useState(1);
  const requests = usePagedList<CodeRequestRecord, { pendingCount: number; maxPending: number }>("/partners/me/code-requests", { page }, partnerRequest);
  const [open, setOpen] = useState(params.get("request") === "1");
  const [cancelling, setCancelling] = useState<string | null>(null);

  const pending = requests.extra.pendingCount ?? 0;
  const max = requests.extra.maxPending ?? 3;
  const blocked = pending >= max ? `You have ${pending} requests waiting for review. Wait for a decision, or cancel one, to send another.` : undefined;
  const active = me.data?.codes.filter((c) => c.status === "active").length ?? 0;

  const openDialog = () => setOpen(true);
  const closeDialog = () => {
    setOpen(false);
    if (params.get("request")) router.replace("/partner/codes");
  };

  const cancel = async (r: CodeRequestRecord) => {
    setCancelling(r._id);
    try {
      const json = await partnerRequest<{ message: string }>(`/partners/me/code-requests/${r._id}`, { method: "DELETE" });
      toast.success(json.message);
      requests.reload();
    } catch (err) {
      toast.error("Couldn't cancel", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setCancelling(null);
    }
  };

  return (
    <div className="space-y-7">
      <PageHeading
        title="Promo codes"
        description="Your codes and referral links, plus requests for new ones."
        actions={
          <Button onClick={openDialog} className="h-10 rounded-xl bg-gradient-to-r from-primary to-[#8d61f5] px-4 font-semibold text-white shadow-[0_10px_24px_-12px_rgba(80,72,229,0.8)] hover:opacity-95">
            <TicketPlus /> Request a new code
          </Button>
        }
      />

      {/* Codes */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-heading text-[17px] font-bold">Your codes</h2>
            <p className="text-[12.5px] text-muted-foreground">{me.data ? `${active} active of ${me.data.codes.length}` : "Loading…"}</p>
          </div>
        </div>
        {me.error && !me.data ? (
          <div className={PORTAL_CARD}><ErrorBlock message={me.error} onRetry={me.reload} /></div>
        ) : !me.data ? (
          <div className="grid gap-4 xl:grid-cols-2"><Skeleton className="h-48 rounded-3xl" /><Skeleton className="h-48 rounded-3xl" /></div>
        ) : me.data.codes.length === 0 ? (
          <div className={cn(PORTAL_CARD, "flex flex-col items-center px-6 py-12 text-center")}>
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><TicketPercent className="h-6 w-6" /></span>
            <p className="mt-4 font-heading text-[15px] font-bold">No promo code yet</p>
            <p className="mt-1 text-[13px] text-muted-foreground">Request one below, or wait for EduNivo to assign your first code.</p>
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">{me.data.codes.map((c) => <CodeTicket key={c._id} c={c} />)}</div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Requests */}
        <PortalPanel
          title="Your requests"
          description={pending ? `${pending} waiting for review` : "Requests you've sent to EduNivo"}
          icon={Inbox}
          bodyClassName="p-0"
          className="lg:order-1"
        >
          {requests.error && !requests.rows.length ? (
            <ErrorBlock message={requests.error} onRetry={requests.reload} />
          ) : requests.firstLoad ? (
            <div className="space-y-3 p-5 sm:p-6"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-20 rounded-2xl" /></div>
          ) : !requests.rows.length ? (
            <div className="flex flex-col items-center px-6 pt-8 pb-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><Inbox className="h-5 w-5" /></span>
              <p className="mt-3 font-heading text-[14.5px] font-bold">No requests yet</p>
              <p className="mt-1 max-w-xs text-[12.5px] text-muted-foreground">Need a code for a webinar, a platform or a school group? Ask EduNivo and track it here.</p>
              <Button variant="outline" className="mt-4 h-9 rounded-xl" onClick={openDialog}><TicketPlus className="text-primary" /> Request a code</Button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-border/60 border-t border-border/60">
              {requests.rows.map((r) => {
                const m = CODE_REQUEST_META[r.type];
                const facts = requestFacts(r);
                return (
                  <li key={r._id} className="flex gap-3.5 px-5 py-4 sm:px-6" data-request={r.requestNo}>
                    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1", m.tint)}><m.icon className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="font-heading text-[14px] font-bold">{m.label}</p>
                        <PartnerStatus status={r.status} />
                      </div>
                      <p className="text-[11.5px] text-muted-foreground">{r.requestNo} · {timeAgo(r.createdAt)}</p>
                      {(r.preferredCode || facts.length > 0) && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {r.preferredCode && <span className="rounded-md bg-primary/8 px-2 py-0.5 font-heading text-[11.5px] font-bold tracking-wider text-primary">{r.preferredCode}</span>}
                          {facts.map((f) => <span key={f} className="rounded-md bg-muted px-2 py-0.5 text-[11.5px] text-foreground/75">{f}</span>)}
                        </div>
                      )}
                      <p className="mt-2 line-clamp-2 text-[12.5px] text-muted-foreground">{r.message}</p>
                      {r.status === "approved" && r.code && (
                        <p className="mt-2.5 flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-[12.5px] text-emerald-800 ring-1 ring-emerald-500/20">
                          <Check className="h-4 w-4 shrink-0" /> <span>Approved. Your new code <b className="font-heading tracking-wider">{r.code}</b> is live above.</span>
                        </p>
                      )}
                      {r.status === "rejected" && (
                        <p className="mt-2.5 rounded-xl bg-rose-500/[0.07] px-3 py-2 text-[12.5px] text-rose-800 ring-1 ring-rose-500/20">
                          <b className="font-semibold">Not approved.</b> {r.adminNote}
                        </p>
                      )}
                      {r.status === "pending" && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1.5 text-[12px] text-amber-700"><Hourglass className="h-3.5 w-3.5" /> Waiting for EduNivo</span>
                          <Button size="sm" variant="ghost" className="h-7 rounded-lg px-2 text-[12px] text-muted-foreground hover:text-destructive" onClick={() => cancel(r)} disabled={cancelling === r._id}>
                            {cancelling === r._id ? <Loader2 className="animate-spin" /> : <X />} Cancel request
                          </Button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <PaginationBar pagination={requests.pagination} onPage={setPage} />
        </PortalPanel>

        {/* Kinds of code */}
        <aside className={cn(WALLET_SURFACE, "h-fit p-6 lg:order-2")}>
          <SurfaceTexture />
          <div className="relative">
            <p className="text-[11.5px] font-semibold tracking-wider text-white/60 uppercase">Need another code?</p>
            <h2 className="mt-1.5 font-heading text-[19px] leading-snug font-extrabold">Get a code made for how you promote</h2>
            <ul className="mt-5 space-y-3">
              {CODE_REQUEST_TYPES.filter((t) => t !== "other").map((t) => {
                const m = CODE_REQUEST_META[t];
                return (
                  <li key={t} className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15"><m.icon className="h-4 w-4" /></span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold">{m.label}</span>
                      <span className="block text-[11.5px] leading-snug text-white/65">{m.description}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <Button onClick={openDialog} className="mt-6 h-11 w-full rounded-xl bg-white font-semibold text-indigo-700 hover:bg-white/90">
              Request a new code <ArrowRight />
            </Button>
            <p className="mt-3 text-center text-[11.5px] text-white/55">Up to {max} requests can wait for review at once.</p>
          </div>
        </aside>
      </div>

      <CodeRequestDialog open={open} onClose={closeDialog} onSent={requests.reload} blocked={blocked} />
    </div>
  );
}
