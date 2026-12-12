"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, BadgeIndianRupee, BarChart3, Bell, Coins, Copy, Eye, Filter, Hourglass, IndianRupee, MousePointerClick, School,
  TicketPercent, TicketPlus, Trophy, UserPlus, Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { partnerRequest } from "@/lib/partners/portalClient";
import { timeAgo } from "@/lib/bugReports/client";
import { ErrorBlock } from "@/components/super-admin/ui";
import { FilterTabs, useSaData, usePagedList } from "@/components/partners/admin/kit";
import { Funnel } from "@/components/partners/shared/Funnel";
import { TrendChart } from "@/components/partners/shared/LazyCharts";
import type { PortalMe } from "@/components/partners/portal/types";
import { CodeTicket, copy } from "@/components/partners/portal/CodeTicket";
import { greeting, inr, PORTAL_CARD, PortalPanel, StatTile, SurfaceTexture, WALLET_SURFACE } from "@/components/partners/portal/ui";
import bannerImage from "@/assets/inner-banner.png";

interface Stats {
  clicks: number; visitors: number; registrations: number; schools: number; paidSchools: number; revenue: number;
  commission: { total: number; pending: number; approved: number; paid: number };
  wallet: { available: number; pending: number; onHold: number; totalEarned: number; totalWithdrawn: number };
  leaderboard: { position: number; of: number };
  performance: { label: string; clicks: number; registrations: number; schools: number; revenue: number }[];
}

type Metric = "clicks" | "registrations" | "schools" | "revenue";
const METRIC_LABEL: Record<Metric, string> = { clicks: "Clicks", registrations: "Registrations", schools: "Schools", revenue: "Revenue" };

// Partner Portal > Dashboard
export default function PartnerDashboard() {
  const me = useSaData<PortalMe>("/partners/me", partnerRequest);
  const stats = useSaData<Stats>("/partners/me/stats", partnerRequest);
  const notices = usePagedList<{ _id: string; title: string; body: string; link: string; readAt: string | null; createdAt: string }>("/partners/me/notifications", { limit: 5 }, partnerRequest);
  const [metric, setMetric] = useState<Metric>("clicks");
  const s = stats.data;
  const busy = stats.loading && !s;
  const firstName = me.data?.profile.name.split(" ")[0];
  const primaryCode = me.data?.codes.find((c) => c.status === "active") ?? me.data?.codes[0];

  if ((me.error && !me.data) || (stats.error && !s)) {
    return (
      <div className={PORTAL_CARD}>
        <ErrorBlock message={me.error || stats.error} onRetry={() => { me.reload(); stats.reload(); }} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome hero */}
      <section className={cn(PORTAL_CARD, "relative overflow-hidden")}>
        <Image src={bannerImage} alt="" priority placeholder="blur" sizes="(min-width: 1024px) 900px, 100vw" className="absolute inset-y-0 right-0 h-full w-full object-cover object-right max-sm:opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-r from-card via-card/95 to-card/10 sm:via-card/85" aria-hidden />
        <div className="relative px-6 py-7 sm:px-8 sm:py-9">
          <p className="text-[12.5px] font-semibold text-primary">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="mt-1 font-heading text-[26px] leading-tight font-extrabold tracking-tight text-foreground sm:text-[32px]">
            {greeting()}{firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1.5 max-w-md text-[14px] text-muted-foreground">Every school you bring to EduNivo earns you commission. Here&apos;s how your referrals are doing.</p>
          {primaryCode && (
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Button className="h-11 rounded-xl bg-gradient-to-r from-primary to-accent px-5 font-semibold text-white shadow-lg shadow-primary/25 hover:opacity-95" onClick={() => copy(primaryCode.link, "Referral link")}>
                <Copy /> Copy my referral link
              </Button>
              <Button variant="outline" className="h-11 rounded-xl bg-card/80 px-4 backdrop-blur" nativeButton={false} render={<Link href="/partner/earnings" />}>
                View earnings <ArrowRight />
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Payout details aren't asked on the application; prompt for them here. */}
      {me.data && !me.data.profile.payout.upi && !me.data.profile.payout.bankAccountNumber && (
        <div className="flex flex-col gap-3 rounded-2xl bg-amber-500/10 px-5 py-4 ring-1 ring-amber-500/25 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2.5 text-[13.5px]">
            <Wallet className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
            <span><b>Add your payout details</b> (UPI ID or bank account) so you can withdraw your earnings.</span>
          </p>
          <Button nativeButton={false} render={<Link href="/partner/profile" />} size="sm" variant="outline" className="shrink-0 rounded-lg bg-card">Add payout details</Button>
        </div>
      )}

      {/* Wallet + stats */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={cn(WALLET_SURFACE, "flex flex-col p-6")}>
          <SurfaceTexture />
          <div className="relative flex items-center justify-between">
            <span className="flex items-center gap-2 text-[13px] font-medium text-white/75"><Wallet className="h-4 w-4" /> Available balance</span>
            <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-white/20">INR</span>
          </div>
          {busy ? <Skeleton className="relative mt-3 h-10 w-40 bg-white/20" /> : <p className="relative mt-2 font-heading text-[38px] leading-tight font-extrabold tracking-tight tabular-nums">{inr(s?.wallet.available ?? 0)}</p>}
          <dl className="relative mt-4 grid grid-cols-2 gap-3 text-[12px]">
            <div className="rounded-xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15">
              <dt className="flex items-center gap-1.5 text-white/65"><Hourglass className="h-3.5 w-3.5" /> Pending</dt>
              <dd className="mt-0.5 font-heading text-[15px] font-bold tabular-nums">{inr(s?.wallet.pending ?? 0)}</dd>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15">
              <dt className="flex items-center gap-1.5 text-white/65"><BadgeIndianRupee className="h-3.5 w-3.5" /> Total earned</dt>
              <dd className="mt-0.5 font-heading text-[15px] font-bold tabular-nums">{inr(s?.wallet.totalEarned ?? 0)}</dd>
            </div>
          </dl>
          <Button nativeButton={false} render={<Link href="/partner/earnings" />} className="relative mt-5 h-11 rounded-xl bg-white font-semibold text-[#312e81] hover:bg-white/90">
            Withdraw earnings <ArrowRight />
          </Button>
        </section>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-2">
          <StatTile loading={busy} label="Clicks" value={(s?.clicks ?? 0).toLocaleString("en-IN")} icon={MousePointerClick} tone="indigo" hint="Visits to your link" />
          <StatTile loading={busy} label="Visitors" value={(s?.visitors ?? 0).toLocaleString("en-IN")} icon={Eye} tone="sky" hint="Unique browsers" />
          <StatTile loading={busy} label="Registrations" value={s?.registrations ?? 0} icon={UserPlus} tone="violet" hint="Schools that signed up" />
          <StatTile loading={busy} label="Schools" value={s?.schools ?? 0} icon={School} tone="emerald" hint={`${s?.paidSchools ?? 0} paid`} />
          <StatTile loading={busy} label="Revenue generated" value={inr(s?.revenue ?? 0)} icon={IndianRupee} tone="amber" hint="Paid by your schools" />
          <StatTile loading={busy} label="Leaderboard" value={s ? `#${s.leaderboard.position}` : "–"} icon={Trophy} tone="rose" hint={s ? `of ${s.leaderboard.of} partners` : undefined} />
        </div>
      </div>

      {/* Promo codes */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-heading text-[17px] font-bold">Your promo codes</h2>
            <p className="text-[12.5px] text-muted-foreground">Share your link. Schools get a discount, you earn commission.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {s && <span className="hidden items-center gap-1.5 rounded-full bg-card px-3 py-1 text-[12px] font-semibold text-muted-foreground ring-1 ring-border/70 md:inline-flex"><Coins className="h-3.5 w-3.5 text-primary" /> {inr(s.commission.total)} earned so far</span>}
            <Link
              href="/partner/codes?request=1"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-[13px] font-semibold text-foreground ring-1 ring-border/80 transition-colors hover:bg-primary/[0.05] hover:ring-primary/30 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <TicketPlus className="h-4 w-4 text-primary" /> Request a code
            </Link>
          </div>
        </div>
        {!me.data ? (
          <Skeleton className="h-48 w-full rounded-3xl" />
        ) : me.data.codes.length === 0 ? (
          <div className={cn(PORTAL_CARD, "flex flex-col items-center px-6 py-12 text-center")}>
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><TicketPercent className="h-6 w-6" /></span>
            <p className="mt-4 font-heading text-[15px] font-bold">No promo code yet</p>
            <p className="mt-1 text-[13px] text-muted-foreground">EduNivo will assign your code shortly.</p>
          </div>
        ) : (
          <>
            <div className="grid gap-4 xl:grid-cols-2">{me.data.codes.slice(0, 2).map((c) => <CodeTicket key={c._id} c={c} />)}</div>
            {me.data.codes.length > 2 && (
              <Link href="/partner/codes" className="flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border py-3 text-[13px] font-semibold text-primary transition-colors hover:bg-primary/[0.04]">
                View all {me.data.codes.length} promo codes <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </>
        )}
      </section>

      {/* Performance + funnel */}
      <div className="grid gap-6 xl:grid-cols-3">
        <PortalPanel title="Performance" description="Last 6 months" icon={BarChart3} className="xl:col-span-2">
          <div className="mb-4 flex">
            <FilterTabs label="Metric" value={metric} onChange={setMetric} options={(Object.keys(METRIC_LABEL) as Metric[]).map((m) => ({ value: m, label: METRIC_LABEL[m] }))} />
          </div>
          {s ? <TrendChart data={s.performance} series={[{ key: metric, label: METRIC_LABEL[metric] }]} money={metric === "revenue"} caption={`${METRIC_LABEL[metric]} per month`} /> : <Skeleton className="h-[260px] w-full rounded-xl" />}
        </PortalPanel>
        <PortalPanel title="Your funnel" description="All time" icon={Filter}>
          {s ? (
            <Funnel stages={[{ stage: "Clicks", value: s.clicks }, { stage: "Registrations", value: s.registrations }, { stage: "Schools", value: s.schools }, { stage: "Paid", value: s.paidSchools }]} />
          ) : (
            <Skeleton className="h-56 w-full rounded-xl" />
          )}
        </PortalPanel>
      </div>

      {/* Activity */}
      <PortalPanel title="Latest updates" icon={Bell} bodyClassName="px-5 pt-3 pb-5 sm:px-6" actions={<Link href="/partner/notifications" className="text-[12.5px] font-semibold text-primary hover:underline">View all</Link>}>
        {notices.firstLoad ? (
          <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}</div>
        ) : notices.rows.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-muted-foreground">You&apos;ll see sign-ups, schools and commission updates here.</p>
        ) : (
          <ol className="relative space-y-4 border-l border-border/70 pl-5">
            {notices.rows.map((n) => (
              <li key={n._id} className="relative">
                <span className={cn("absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full ring-4 ring-card", n.readAt ? "bg-muted-foreground/40" : "bg-primary")} aria-hidden />
                <p className={cn("text-[13.5px]", !n.readAt && "font-semibold")}>{n.title}</p>
                <p className="text-[12px] text-muted-foreground">{n.body ? `${n.body} · ` : ""}{timeAgo(n.createdAt)}</p>
              </li>
            ))}
          </ol>
        )}
      </PortalPanel>

    </div>
  );
}
