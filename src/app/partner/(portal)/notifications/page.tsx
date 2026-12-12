"use client";

import { useState, type ComponentType } from "react";
import Link from "next/link";
import {
  BadgeCheck, Bell, CheckCheck, ChevronRight, CircleX, Coins, Landmark, School, TicketCheck, TicketPercent, TicketX, TimerOff, UserPlus, Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/bugReports/client";
import { PARTNER_UNREAD_EVENT, partnerRequest } from "@/lib/partners/portalClient";
import { ErrorBlock } from "@/components/super-admin/ui";
import { PaginationBar, usePagedList } from "@/components/partners/admin/kit";
import { PageHeading, PORTAL_CARD } from "@/components/partners/portal/ui";

interface Notice {
  _id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  readAt: string | null;
  createdAt: string;
}

/** Icon + colour per notification type. */
const TYPE_STYLE: Record<string, { icon: ComponentType<{ className?: string }>; cls: string }> = {
  approved: { icon: BadgeCheck, cls: "bg-indigo-500/10 text-indigo-600" },
  promo_assigned: { icon: TicketPercent, cls: "bg-violet-500/10 text-violet-600" },
  code_request_approved: { icon: TicketCheck, cls: "bg-emerald-500/10 text-emerald-600" },
  code_request_rejected: { icon: TicketX, cls: "bg-rose-500/10 text-rose-600" },
  promo_expired: { icon: TimerOff, cls: "bg-amber-500/12 text-amber-600" },
  school_registered: { icon: UserPlus, cls: "bg-sky-500/10 text-sky-600" },
  school_created: { icon: School, cls: "bg-sky-500/10 text-sky-600" },
  commission_added: { icon: Coins, cls: "bg-emerald-500/10 text-emerald-600" },
  commission_approved: { icon: Wallet, cls: "bg-emerald-500/10 text-emerald-600" },
  commission_rejected: { icon: CircleX, cls: "bg-rose-500/10 text-rose-600" },
  withdrawal_approved: { icon: BadgeCheck, cls: "bg-emerald-500/10 text-emerald-600" },
  withdrawal_paid: { icon: Landmark, cls: "bg-emerald-500/10 text-emerald-600" },
  withdrawal_rejected: { icon: CircleX, cls: "bg-rose-500/10 text-rose-600" },
};
const FALLBACK = { icon: Bell, cls: "bg-primary/10 text-primary" };

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

// Partner Portal > Notifications
export default function PartnerNotificationsPage() {
  const [page, setPage] = useState(1);
  const list = usePagedList<Notice, { unread: number }>("/partners/me/notifications", { page }, partnerRequest);

  const markAll = async () => {
    try {
      await partnerRequest("/partners/me/notifications", { method: "PATCH" });
      list.reload();
      window.dispatchEvent(new Event(PARTNER_UNREAD_EVENT));
    } catch (err) {
      toast.error("Couldn't update", { description: err instanceof Error ? err.message : undefined });
    }
  };

  const groups = [
    { label: "Today", rows: list.rows.filter((n) => isToday(n.createdAt)) },
    { label: "Earlier", rows: list.rows.filter((n) => !isToday(n.createdAt)) },
  ].filter((g) => g.rows.length);

  return (
    <div className="space-y-6">
      <PageHeading
        title="Notifications"
        description={list.extra.unread ? `${list.extra.unread} unread · approvals, schools, commission and payouts` : "Approvals, new schools, commission and payout updates."}
        actions={!!list.extra.unread && <Button variant="outline" className="rounded-xl bg-card" onClick={markAll}><CheckCheck /> Mark all as read</Button>}
      />
      <section className={cn(PORTAL_CARD, "overflow-hidden")}>
        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : list.firstLoad ? (
          <div className="space-y-2 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
        ) : list.rows.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Bell className="h-6 w-6" /></span>
            <p className="mt-4 font-heading text-[15px] font-bold">You&apos;re all caught up</p>
            <p className="mt-1 text-[13px] text-muted-foreground">Updates about your schools, commission and payouts appear here.</p>
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.label}>
              <p className="bg-muted/40 px-5 py-2 text-[11px] font-bold tracking-[0.08em] text-muted-foreground uppercase sm:px-6">{g.label}</p>
              <ul className="divide-y divide-border/60">
                {g.rows.map((n) => {
                  const st = TYPE_STYLE[n.type] ?? FALLBACK;
                  const body = (
                    <>
                      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", st.cls)}><st.icon className="h-[18px] w-[18px]" /></span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-[14px] text-foreground", !n.readAt && "font-semibold")}>{n.title}</span>
                        {n.body && <span className="block truncate text-[13px] text-muted-foreground">{n.body}</span>}
                        <span className="block text-[11.5px] text-muted-foreground/80">{timeAgo(n.createdAt)}</span>
                      </span>
                      {!n.readAt && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                      {n.link && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />}
                    </>
                  );
                  const cls = cn("flex items-center gap-3.5 px-5 py-4 sm:px-6", !n.readAt && "bg-primary/[0.025]");
                  return <li key={n._id}>{n.link ? <Link href={n.link} className={cn(cls, "transition-colors hover:bg-muted/50")}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
                })}
              </ul>
            </div>
          ))
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </section>
    </div>
  );
}
