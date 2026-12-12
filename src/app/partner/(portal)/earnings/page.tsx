"use client";

import { useState, type FormEvent } from "react";
import { ArrowDownToLine, ArrowUpRight, Banknote, Clock, Coins, Hourglass, Landmark, Loader2, PiggyBank, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatDate, formatINR } from "@/lib/superAdminApi";
import { partnerRequest } from "@/lib/partners/portalClient";
import { EmptyBlock, ErrorBlock, PRIMARY_CTA } from "@/components/super-admin/ui";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeading, PORTAL_CARD, SurfaceTexture, WALLET_SURFACE } from "@/components/partners/portal/ui";
import { DataTable, type Column } from "@/components/super-admin/DataTable";
import { amountLabel, FilterTabs, PaginationBar, PartnerStatus, useSaData, usePagedList } from "@/components/partners/admin/kit";
import type { PortalMe } from "@/components/partners/portal/types";

interface Stats {
  wallet: { available: number; pending: number; onHold: number; totalEarned: number; totalWithdrawn: number };
}
interface CommissionRow { _id: string; schoolName: string; code: string; kind: string; baseAmount: number; commissionType: "flat" | "percentage"; rate: number; amount: number; status: string; createdAt: string }
interface TxnRow { _id: string; kind: string; direction: "credit" | "debit"; amount: number; availableAfter: number; description: string; createdAt: string }
interface WithdrawalRow { _id: string; requestNo: string; amount: number; method: string; status: string; adminNote: string; transactionRef: string; createdAt: string; paidAt: string | null }

type Tab = "commissions" | "transactions" | "withdrawals";

// Partner Portal > Earnings: wallet, commissions, ledger and payouts.
export default function PartnerEarningsPage() {
  const stats = useSaData<Stats>("/partners/me/stats", partnerRequest);
  const me = useSaData<PortalMe>("/partners/me", partnerRequest);
  const [tab, setTab] = useState<Tab>("commissions");
  const [page, setPage] = useState(1);
  const list = usePagedList<CommissionRow & TxnRow & WithdrawalRow>(`/partners/me/${tab}`, { page }, partnerRequest);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const w = stats.data?.wallet;
  const busy = stats.loading && !w;

  const refresh = () => {
    stats.reload();
    list.reload();
  };

  const commissionCols: Column<CommissionRow>[] = [
    { id: "school", header: "School", cell: (r) => <span className="font-semibold">{r.schoolName}<span className="block text-[12px] font-normal text-muted-foreground">{r.code} · {r.kind === "renewal" ? "Renewal" : "First payment"}</span></span> },
    { id: "paid", header: "School paid", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => formatINR(r.baseAmount) },
    { id: "rate", header: "Rate", cell: (r) => amountLabel(r.commissionType, r.rate) },
    { id: "amount", header: "Commission", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => <b>{formatINR(r.amount)}</b> },
    { id: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span> },
    { id: "status", header: "Status", cell: (r) => <PartnerStatus status={r.status} /> },
  ];
  const txnCols: Column<TxnRow>[] = [
    { id: "desc", header: "Transaction", cell: (r) => <span className="font-medium">{r.description}</span> },
    { id: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span> },
    {
      id: "amount",
      header: "Amount",
      className: "text-right tabular-nums",
      headerClassName: "text-right",
      cell: (r) =>
        r.kind === "withdrawal_paid" ? (
          <span className="text-muted-foreground">{formatINR(r.amount)} sent</span>
        ) : (
          <b className={r.direction === "credit" ? "text-success" : "text-foreground"}>{r.direction === "credit" ? "+" : "−"}{formatINR(r.amount)}</b>
        ),
    },
    { id: "balance", header: "Balance", className: "text-right tabular-nums text-muted-foreground", headerClassName: "text-right", cell: (r) => formatINR(r.availableAfter) },
  ];
  const withdrawalCols: Column<WithdrawalRow>[] = [
    { id: "no", header: "Request", cell: (r) => <span className="font-semibold">{r.requestNo}</span> },
    { id: "amount", header: "Amount", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => <b>{formatINR(r.amount)}</b> },
    { id: "method", header: "To", cell: (r) => (r.method === "upi" ? "UPI" : "Bank") },
    { id: "date", header: "Requested", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span> },
    { id: "status", header: "Status", cell: (r) => <span><PartnerStatus status={r.status} />{r.transactionRef && <span className="mt-1 block text-[11.5px] text-muted-foreground">Ref {r.transactionRef}</span>}{r.status === "rejected" && r.adminNote && <span className="mt-1 block text-[11.5px] text-muted-foreground">{r.adminNote}</span>}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeading title="Earnings" description="Commission is added when a school you referred pays, and becomes withdrawable once approved." />

      {stats.error && !w ? (
        <div className={PORTAL_CARD}><ErrorBlock message={stats.error} onRetry={stats.reload} /></div>
      ) : (
        <section className={cn(WALLET_SURFACE, "p-6 sm:p-8")}>
          <SurfaceTexture />
          <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-center">
            <div>
              <p className="flex items-center gap-2 text-[13px] font-medium text-white/75"><Wallet className="h-4 w-4" /> Available to withdraw</p>
              {busy ? <Skeleton className="mt-3 h-12 w-48 bg-white/20" /> : <p className="mt-1.5 font-heading text-[44px] leading-none font-extrabold tracking-tight tabular-nums">{formatINR(w?.available ?? 0)}</p>}
              <Button className="mt-5 h-11 rounded-xl bg-white px-5 font-semibold text-[#312e81] hover:bg-white/90" onClick={() => setWithdrawOpen(true)} disabled={!w || w.available <= 0}>
                <ArrowDownToLine /> Withdraw
              </Button>
              {me.data && <p className="mt-2.5 text-[12px] text-white/60">Minimum withdrawal {formatINR(me.data.minWithdrawal)} · paid to your UPI or bank</p>}
            </div>
            <dl className="grid grid-cols-2 gap-3">
              {[
                { label: "Pending approval", value: w?.pending, icon: Hourglass },
                { label: "In withdrawal", value: w?.onHold, icon: Clock },
                { label: "Total earned", value: w?.totalEarned, icon: PiggyBank },
                { label: "Paid out", value: w?.totalWithdrawn, icon: Banknote },
              ].map((t) => (
                <div key={t.label} className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-sm">
                  <dt className="flex items-center gap-1.5 text-[12px] text-white/65"><t.icon className="h-3.5 w-3.5" /> {t.label}</dt>
                  <dd className="mt-1 font-heading text-[20px] font-extrabold tabular-nums">{busy ? "–" : formatINR(t.value ?? 0)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      <section className={cn(PORTAL_CARD, "overflow-hidden")}>
        <div className="border-b border-border/60 px-5 py-4 sm:px-6">
          <FilterTabs
            label="Earnings view"
            value={tab}
            onChange={(v) => {
              setTab(v);
              setPage(1);
            }}
            options={[{ value: "commissions", label: "Commissions" }, { value: "transactions", label: "Transactions" }, { value: "withdrawals", label: "Withdrawals" }]}
          />
        </div>
        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : tab === "commissions" ? (
          <DataTable columns={commissionCols} rows={list.rows} rowKey={(r) => r._id} loading={list.loading && !list.rows.length} minWidth={680} empty={<EmptyBlock icon={Coins} title="No commission yet" description="Share your referral link. Commission appears when a referred school pays." />} />
        ) : tab === "transactions" ? (
          <DataTable columns={txnCols} rows={list.rows} rowKey={(r) => r._id} loading={list.loading && !list.rows.length} minWidth={560} empty={<EmptyBlock icon={ArrowUpRight} title="No transactions yet" />} />
        ) : (
          <DataTable columns={withdrawalCols} rows={list.rows} rowKey={(r) => r._id} loading={list.loading && !list.rows.length} minWidth={560} empty={<EmptyBlock icon={Landmark} title="No withdrawals yet" />} />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </section>

      <WithdrawDialog open={withdrawOpen} onClose={() => setWithdrawOpen(false)} available={w?.available ?? 0} me={me.data} onDone={refresh} />
    </div>
  );
}

function WithdrawDialog({ open, onClose, available, me, onDone }: { open: boolean; onClose: () => void; available: number; me: PortalMe | null; onDone: () => void }) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"upi" | "bank">("upi");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setAmount(String(Math.floor(available)));
      setNote("");
      setError("");
      setMethod(me?.profile.payout.upi ? "upi" : "bank");
    }
  }
  const min = me?.minWithdrawal ?? 0;
  const payout = me?.profile.payout ?? {};
  const hasUpi = !!payout.upi;
  const hasBank = !!(payout.bankAccountNumber && payout.bankIfsc);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!(n >= min)) return setError(`The minimum withdrawal is ${formatINR(min)}.`);
    if (n > available) return setError("That's more than your available balance.");
    setSaving(true);
    setError("");
    try {
      const json = await partnerRequest("/partners/me/withdrawals", { method: "POST", body: { amount: n, method, note } });
      toast.success(json.message, { description: "We'll notify you when it's approved and paid." });
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't request the withdrawal.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="font-heading text-[17px] font-bold">Withdraw earnings</DialogTitle>
        <DialogDescription className="text-[12.5px]">Available: <b className="text-foreground">{formatINR(available)}</b> · minimum {formatINR(min)}</DialogDescription>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="wd-amount">Amount (₹)</Label>
            <Input id="wd-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} className="h-11 rounded-xl text-[16px] font-semibold" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Pay to</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {([["upi", "UPI", hasUpi ? payout.upi : "Add a UPI ID in Profile"], ["bank", "Bank account", hasBank ? `${payout.bankName || "Account"} ••${payout.bankAccountNumber.slice(-4)}` : "Add bank details in Profile"]] as const).map(([value, label, hint]) => {
                const enabled = value === "upi" ? hasUpi : hasBank;
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={!enabled}
                    onClick={() => setMethod(value)}
                    aria-pressed={method === value}
                    className={cn("rounded-xl p-3 text-left ring-1 transition-all disabled:opacity-50", method === value && enabled ? "bg-primary/[0.06] ring-2 ring-primary" : "ring-border hover:ring-primary/40")}
                  >
                    <span className="block text-[13.5px] font-semibold">{label}</span>
                    <span className="block truncate text-[12px] text-muted-foreground">{hint}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wd-note">Note <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Textarea id="wd-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className="rounded-xl" />
          </div>
          {error && <p role="alert" className="text-[13px] text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" className={PRIMARY_CTA} disabled={saving || (!hasUpi && !hasBank)}>{saving && <Loader2 className="animate-spin" />} Request withdrawal</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
