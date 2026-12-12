"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft, Banknote, Coins, Copy, Eye, IndianRupee, KeyRound, Link2, MousePointerClick, Plus, Power, School, TicketPercent, Trash2, Trophy, UserCheck, UsersRound, Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { formatDate, formatINR, saRequest } from "@/lib/superAdminApi";
import { AdminPanel, EmptyBlock, ErrorBlock, KpiCard, PRIMARY_CTA } from "@/components/super-admin/ui";
import { amountLabel, Detail, initials, PartnerStatus, PLATFORM_LABELS, useSaData } from "@/components/partners/admin/kit";
import { PromoCodeDialog, type PromoCodeRecord, type PromoDialogState } from "@/components/partners/admin/PromoCodeDialogs";
import { TrendChart } from "@/components/partners/shared/LazyCharts";

interface InfluencerDetail {
  influencer: {
    _id: string; name: string; email: string; phone: string; city: string; state: string; country: string; primaryPlatform: string; followers: number;
    socials: Record<string, string>; payout: { upi: string; bankName: string; bankAccountNumber: string; bankIfsc: string; pan: string; gst: string };
    status: string; lastLoginAt: string | null; createdAt: string;
  };
  codes: PromoCodeRecord[];
  stats: {
    clicks: number; visitors: number; registrations: number; schools: number; paidSchools: number; revenue: number;
    commission: { total: number; pending: number; approved: number; paid: number };
    wallet: { available: number; pending: number; onHold: number; totalEarned: number; totalWithdrawn: number };
    leaderboard: { position: number; of: number };
    performance: { label: string; clicks: number; registrations: number; schools: number; revenue: number }[];
  };
  schools: { _id: string; schoolName: string; code: string; source: string; paymentsCount: number; totalRevenue: number; createdAt: string }[];
  commissions: { _id: string; schoolName: string; code: string; kind: string; baseAmount: number; amount: number; status: string; createdAt: string }[];
  withdrawals: { _id: string; requestNo: string; amount: number; method: string; status: string; transactionRef: string; createdAt: string }[];
}

const SOURCE_LABEL: Record<string, string> = { referral_link: "Referral link", promo_code: "Promo code", email_match: "Referral (email match)" };

// Super Admin > Partner Management > Influencers > one partner
export default function InfluencerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, loading, reload } = useSaData<InfluencerDetail>(`/superadmin/partners/influencers/${id}`);
  const [codeDialog, setCodeDialog] = useState<PromoDialogState>(null);
  const router = useRouter();
  const [confirm, setConfirm] = useState<"activate" | "deactivate" | "reset_password" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [newLogin, setNewLogin] = useState<{ email: string; temporaryPassword: string } | null>(null);

  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm === "delete") {
        const json = await saRequest(`/superadmin/partners/influencers/${id}`, { method: "DELETE" });
        toast.success(json.message);
        router.replace("/super-admin/partners/influencers");
        return;
      }
      const json = await saRequest(`/superadmin/partners/influencers/${id}`, { method: "PATCH", body: { action: confirm } });
      toast.success(json.message);
      if (json.data?.temporaryPassword) setNewLogin(json.data);
      setConfirm(null);
      reload();
    } catch (err) {
      toast.error("Couldn't update the partner", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  if (error && !data) return <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel>;
  if (!data || loading && data.influencer._id !== id) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
      </div>
    );
  }

  const { influencer: p, stats, codes } = data;
  const confirmCopy = confirm && {
    activate: { title: `Activate ${p.name}?`, description: "They can sign in again and their active codes start counting.", label: "Activate", variant: "default" as const },
    deactivate: { title: `Deactivate ${p.name}?`, description: "They're signed out at once and their codes stop counting new referrals. Earnings already approved stay in their wallet.", label: "Deactivate", variant: "destructive" as const },
    delete: { title: `Delete ${p.name} permanently?`, description: "Their login, wallet, transaction history, notifications and unused promo codes are removed permanently. Used promo codes are disabled, and commission and payout records are kept for your accounts. This can't be undone.", label: "Delete partner", variant: "destructive" as const },
    reset_password: { title: `Reset ${p.name}'s password?`, description: "A new temporary password is created and shown to you once, and also emailed to them. They're signed out everywhere.", label: "Reset password", variant: "default" as const },
  }[confirm];

  return (
    <div className="space-y-6">
      <div>
        <Link href="/super-admin/partners/influencers" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> All influencers
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-accent text-[15px] font-bold text-white shadow-lg shadow-primary/25">{initials(p.name)}</span>
            <div className="min-w-0">
              <h1 className="flex flex-wrap items-center gap-2 font-heading text-[22px] font-bold tracking-tight sm:text-[26px]">{p.name} <PartnerStatus status={p.status} /></h1>
              <p className="truncate text-[13px] text-muted-foreground">{p.email} · {PLATFORM_LABELS[p.primaryPlatform]} · joined {formatDate(p.createdAt)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => setConfirm("reset_password")}><KeyRound /> Reset password</Button>
            {p.status === "active" ? (
              <Button variant="outline" className="rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirm("deactivate")}><Power /> Deactivate</Button>
            ) : (
              <>
                <Button variant="outline" className="rounded-xl" onClick={() => setConfirm("activate")}><UserCheck /> Activate</Button>
                <Button variant="outline" className="rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirm("delete")}><Trash2 /> Delete partner</Button>
              </>
            )}
            <Button className={PRIMARY_CTA} onClick={() => setCodeDialog({ mode: "create", influencerId: p._id })}><Plus /> New promo code</Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard label="Clicks" value={stats.clicks.toLocaleString("en-IN")} icon={MousePointerClick} hint={`${stats.visitors.toLocaleString("en-IN")} unique visitors`} />
        <KpiCard label="Schools" value={stats.schools} icon={School} tone="info" hint={`${stats.registrations} registrations · ${stats.paidSchools} paid`} />
        <KpiCard label="Revenue generated" value={formatINR(stats.revenue)} icon={IndianRupee} tone="success" />
        <KpiCard label="Commission" value={formatINR(stats.commission.total)} icon={Coins} tone="accent" hint={`${formatINR(stats.commission.pending)} pending approval`} />
        <KpiCard label="Wallet balance" value={formatINR(stats.wallet.available)} icon={Wallet} tone="primary" hint={`${formatINR(stats.wallet.onHold)} in payout requests`} />
        <KpiCard label="Paid out" value={formatINR(stats.wallet.totalWithdrawn)} icon={Banknote} tone="coral" />
        <KpiCard label="Leaderboard" value={`#${stats.leaderboard.position}`} icon={Trophy} tone="warning" hint={`of ${stats.leaderboard.of} active partners`} />
        <KpiCard label="Promo codes" value={codes.length} icon={TicketPercent} tone="info" hint={`${codes.filter((c) => c.effectiveStatus === "active").length} active`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <AdminPanel title="Performance" description="Last 6 months" icon={Eye} className="xl:col-span-2">
          <TrendChart data={stats.performance} series={[{ key: "clicks", label: "Clicks" }, { key: "registrations", label: "Registrations" }]} caption="Clicks and registrations per month" />
        </AdminPanel>
        <AdminPanel title="Profile & payout" icon={UsersRound}>
          <dl className="grid grid-cols-2 gap-4">
            <Detail label="Phone">{p.phone}</Detail>
            <Detail label="Location">{[p.city, p.state].filter(Boolean).join(", ")}</Detail>
            <Detail label="Followers">{p.followers.toLocaleString("en-IN")}</Detail>
            <Detail label="Last sign-in">{p.lastLoginAt ? formatDate(p.lastLoginAt) : "Never"}</Detail>
            <Detail label="UPI">{p.payout.upi}</Detail>
            <Detail label="Bank">{p.payout.bankAccountNumber ? `${p.payout.bankName || "Account"} ••${p.payout.bankAccountNumber.slice(-4)}` : ""}</Detail>
            <Detail label="PAN">{p.payout.pan}</Detail>
            <Detail label="GST">{p.payout.gst}</Detail>
          </dl>
        </AdminPanel>
      </div>

      <AdminPanel title="Promo codes" icon={TicketPercent} bodyClassName="p-0">
        {codes.length === 0 ? (
          <EmptyBlock icon={TicketPercent} title="No codes yet" />
        ) : (
          <ul className="divide-y divide-border/60">
            {codes.map((c) => (
              <li key={c._id} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-heading font-bold tracking-wide">{c.code} <PartnerStatus status={c.effectiveStatus} /></p>
                  <p className="text-[12.5px] text-muted-foreground">
                    {amountLabel(c.discountType, c.discountValue)} off · {amountLabel(c.commissionType, c.commissionValue)} commission ({c.commissionPlan === "lifetime" ? "lifetime" : "first payment"}) · used {c.usedCount}/{c.usageLimit ?? "∞"}
                    {c.campaign ? ` · ${c.campaign.name}` : ""}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-lg"
                  onClick={async () => {
                    await navigator.clipboard.writeText(`${window.location.origin}/register?ref=${c.code}`).catch(() => {});
                    toast.success("Referral link copied");
                  }}
                >
                  <Link2 /> Copy link
                </Button>
              </li>
            ))}
          </ul>
        )}
      </AdminPanel>

      <div className="grid gap-6 xl:grid-cols-2">
        <AdminPanel title="Referred schools" icon={School} bodyClassName="p-0">
          {data.schools.length === 0 ? (
            <EmptyBlock icon={School} title="No schools yet" />
          ) : (
            <ul className="divide-y divide-border/60">
              {data.schools.map((s) => (
                <li key={s._id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-semibold">{s.schoolName}</span>
                    <span className="block text-[12px] text-muted-foreground">{SOURCE_LABEL[s.source]} · {s.code} · {formatDate(s.createdAt)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-heading text-[14px] font-bold tabular-nums">{formatINR(s.totalRevenue)}</span>
                    <span className="block text-[11.5px] text-muted-foreground">{s.paymentsCount === 0 ? "Trial" : `${s.paymentsCount} payment${s.paymentsCount === 1 ? "" : "s"}`}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AdminPanel>
        <AdminPanel title="Recent commissions" icon={Coins} bodyClassName="p-0" actions={<Link href={`/super-admin/partners/commissions?influencerId=${p._id}`} className="text-[12.5px] font-semibold text-primary hover:underline">View all</Link>}>
          {data.commissions.length === 0 ? (
            <EmptyBlock icon={Coins} title="No commissions yet" />
          ) : (
            <ul className="divide-y divide-border/60">
              {data.commissions.map((c) => (
                <li key={c._id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-semibold">{c.schoolName}</span>
                    <span className="block text-[12px] text-muted-foreground">{c.kind === "renewal" ? "Renewal" : "First payment"} of {formatINR(c.baseAmount)} · {formatDate(c.createdAt)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-heading text-[14px] font-bold tabular-nums">{formatINR(c.amount)}</span>
                    <PartnerStatus status={c.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AdminPanel>
      </div>

      <PromoCodeDialog state={codeDialog} onClose={() => setCodeDialog(null)} onSaved={reload} />
      {/* New temporary password, shown once (it is also emailed to the partner). */}
      <Dialog open={!!newLogin} onOpenChange={(o) => !o && setNewLogin(null)}>
        <DialogContent className="sm:max-w-md">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><KeyRound className="h-5 w-5" /></span>
            <div>
              <DialogTitle className="font-heading text-[17px] font-bold">New Partner Portal password</DialogTitle>
              <DialogDescription className="text-[12.5px]">Share these privately. The partner must change the password at first sign-in.</DialogDescription>
            </div>
          </div>
          <div className="space-y-2.5">
            {newLogin && [
              { label: "Sign in at", value: `${typeof window === "undefined" ? "" : window.location.origin}/partner/login` },
              { label: "Email", value: newLogin.email },
              { label: "Temporary password", value: newLogin.temporaryPassword },
            ].map((r) => (
              <div key={r.label} className="flex items-center gap-3 rounded-xl bg-muted/50 px-4 py-2.5 ring-1 ring-border/60">
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-medium text-muted-foreground">{r.label}</p>
                  <p className="truncate font-mono text-[13.5px] font-semibold text-foreground">{r.value}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-lg"
                  onClick={() => navigator.clipboard.writeText(r.value).then(() => toast.success(`${r.label} copied`), () => toast.error("Couldn't copy", { description: r.value }))}
                >
                  <Copy /> Copy
                </Button>
              </div>
            ))}
          </div>
          <p className="text-[12px] text-muted-foreground">This password is shown only once. It was also emailed to the partner.</p>
          <div className="flex justify-end">
            <Button className={PRIMARY_CTA} onClick={() => setNewLogin(null)}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirmCopy?.title ?? ""}
        description={confirmCopy?.description}
        confirmLabel={confirmCopy?.label}
        variant={confirmCopy?.variant}
        loading={busy}
        onConfirm={run}
      />
    </div>
  );
}
