"use client";

import type { ReactNode } from "react";
import { CalendarClock, ChevronRight, Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useSaData } from "@/components/partners/admin/kit";
import { ErrorBlock, StatusPill } from "@/components/super-admin/ui";
import { CHANNEL_LABELS, MAX_PAGES_PER_VISIT } from "@/lib/visits/shared";
import {
  CHANNEL_ICONS, DEVICE_ICONS, DEVICE_LABELS, browserLabel, fmtDate, fmtDay, fmtDuration, fmtTime, fmtTimeSec, languageName, locationLabel, osLabel,
  sourceLabel, visitSeconds, visitorLabel, type VisitDetail, type VisitRow,
} from "@/components/super-admin/visitors/format";

// Super Admin > Visitors > one visit: who, from where, on what, and every
// page they opened with the time spent on each; plus this visitor's other
// visits still on record (click one to open it here).

interface Detail {
  visit: VisitDetail;
  visitor: { totalVisits: number; firstSeenAt: string };
  others: (Omit<VisitRow, "referrer" | "utm" | "ip" | "userAgent"> & { _id: string })[];
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[11.5px] font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-[13.5px] font-semibold break-words text-foreground">{children || "—"}</dd>
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{children}</h3>;
}

export function VisitSheet({ visitId, onClose, onOpenVisit }: { visitId: string | null; onClose: () => void; onOpenVisit: (id: string) => void }) {
  const detail = useSaData<Detail>(visitId ? `/superadmin/visitors/${visitId}` : null);
  const ready = detail.data && detail.data.visit._id === visitId ? detail.data : null;

  return (
    <Sheet open={!!visitId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {!ready ? (
          detail.error ? (
            <div className="flex-1">
              <SheetTitle className="sr-only">Visit</SheetTitle>
              <ErrorBlock message={detail.error} onRetry={detail.reload} />
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-muted-foreground">
              <SheetTitle className="sr-only">Loading visit</SheetTitle>
              <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading" />
            </div>
          )
        ) : (
          <VisitBody data={ready} onClose={onClose} onOpenVisit={onOpenVisit} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function VisitBody({ data, onClose, onOpenVisit }: { data: Detail; onClose: () => void; onOpenVisit: (id: string) => void }) {
  const v = data.visit;
  const ChannelIcon = CHANNEL_ICONS[v.source];
  const DeviceIcon = DEVICE_ICONS[v.device];
  const seconds = visitSeconds(v);
  const campaign = [v.utm.campaign, [v.utm.source, v.utm.medium].filter(Boolean).join(" / ")].filter(Boolean).join(" · ");

  return (
    <>
      <div className="border-b border-border/60 px-6 pt-6 pb-4 pr-12">
        <p className="text-[11.5px] font-semibold tracking-wider text-primary uppercase">Visit</p>
        <SheetTitle className="mt-1 font-heading text-[19px] font-bold">{v.account?.name ?? visitorLabel(v.visitorId)}</SheetTitle>
        {v.account && (
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {v.account.roleLabel}
            {v.account.schoolName ? ` · ${v.account.schoolName}` : ""}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {v.account && <StatusPill tone="info" label="Signed in" />}
          <StatusPill tone="neutral" label={v.returning ? "Returning visitor" : "First visit"} />
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
            <CalendarClock className="h-3.5 w-3.5" /> {fmtDay(v.startedAt)}, {fmtDate(v.startedAt)} at {fmtTime(v.startedAt)} IST
          </span>
        </div>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-2xl bg-muted/40 p-4 ring-1 ring-border/60">
          <Field label="Time on site">{seconds >= 1 ? fmtDuration(seconds) : "Under a second"}</Field>
          <Field label="Pages viewed">{v.pageCount}</Field>
          <Field label="Location" className="col-span-2">{locationLabel(v)}</Field>
          <Field label="IP address">{v.ip}</Field>
          <Field label="Arrived from">
            <span className="inline-flex items-center gap-1.5">
              <ChannelIcon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden /> {sourceLabel(v)}
            </span>
            {v.sourceName && <span className="block text-[12px] font-medium text-muted-foreground">{CHANNEL_LABELS[v.source]}</span>}
          </Field>
          {v.referrer && (
            <Field label="Referring page" className="col-span-2">
              <a href={v.referrer} target="_blank" rel="noopener noreferrer nofollow" className="font-medium break-all text-primary hover:underline">
                {v.referrer}
              </a>
            </Field>
          )}
          {campaign && <Field label="Campaign (UTM)" className="col-span-2">{campaign}</Field>}
          <Field label="Device">
            <span className="inline-flex items-center gap-1.5">
              <DeviceIcon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden /> {DEVICE_LABELS[v.device]}
            </span>
            {v.deviceModel && <span className="block text-[12px] font-medium text-muted-foreground">{v.deviceModel}</span>}
          </Field>
          <Field label="Screen">{v.screen.replace("x", " × ")}</Field>
          <Field label="Browser">{browserLabel(v)}</Field>
          <Field label="Operating system">{osLabel(v)}</Field>
          <Field label="Language">{languageName(v.language)}</Field>
          <Field label="Time zone">{v.timezone}</Field>
          {v.pwa && <Field label="Opened from" className="col-span-2">The installed EduNivo app</Field>}
        </dl>

        <section>
          <SectionTitle>Pages, in order</SectionTitle>
          <ol className="relative space-y-0.5 border-l border-border/70 pl-4">
            {v.pages.map((p, i) => {
              const next = v.pages[i + 1]?.at ?? (i === v.pages.length - 1 && v.pageCount <= v.pages.length ? v.lastSeenAt : null);
              const spent = next ? (new Date(next).getTime() - new Date(p.at).getTime()) / 1000 : null;
              return (
                <li key={`${p.at}-${i}`} className="relative py-1.5">
                  <span className="absolute top-3 -left-[21px] h-2 w-2 rounded-full bg-primary ring-2 ring-card" aria-hidden />
                  <p className="text-[13px] font-semibold break-all text-foreground">{p.path}</p>
                  <p className="text-[12px] text-muted-foreground">
                    {fmtTimeSec(p.at)}
                    {spent !== null && spent >= 1 ? ` · ${fmtDuration(spent)} on this page` : ""}
                  </p>
                </li>
              );
            })}
          </ol>
          {v.pageCount > v.pages.length && (
            <p className="mt-2 text-[12px] text-muted-foreground">
              Showing the first {MAX_PAGES_PER_VISIT} of {v.pageCount} pages. The last one was {v.exitPath}.
            </p>
          )}
        </section>

        <section>
          <SectionTitle>This visitor</SectionTitle>
          <p className="text-[13px] text-muted-foreground">
            {data.visitor.totalVisits === 1 ? "This is their only visit on record" : `${data.visitor.totalVisits} visits on record`}, first seen {fmtDate(data.visitor.firstSeenAt)}.
            <span className="mt-1 block text-[12px]">
              Visitor ID <span className="font-medium text-foreground">{v.visitorId}</span>
            </span>
          </p>
          {data.others.length > 0 && (
            <ul className="mt-3 divide-y divide-border/50 overflow-hidden rounded-xl ring-1 ring-border/60">
              {data.others.map((o) => (
                <li key={o._id}>
                  <button
                    type="button"
                    onClick={() => onOpenVisit(o._id)}
                    className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-primary/[0.04] focus-visible:bg-primary/[0.06] focus-visible:outline-none"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-foreground">
                        {fmtDate(o.startedAt)}, {fmtTime(o.startedAt)}
                        {o.account && <LogIn className="ml-1.5 inline h-3.5 w-3.5 text-muted-foreground" aria-label="Signed in" />}
                      </p>
                      <p className="truncate text-[12px] text-muted-foreground">
                        {o.pageCount} {o.pageCount === 1 ? "page" : "pages"} · {sourceLabel(o)} · {o.entryPath}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionTitle>Browser details</SectionTitle>
          <p className="rounded-xl bg-muted/40 px-3.5 py-2.5 text-[12px] leading-relaxed break-all text-muted-foreground ring-1 ring-border/60">{v.userAgent || "—"}</p>
        </section>
      </div>

      <div className="flex justify-end border-t border-border/60 px-6 py-3.5">
        <Button size="sm" variant="outline" className="rounded-lg" onClick={onClose}>
          Close
        </Button>
      </div>
    </>
  );
}
