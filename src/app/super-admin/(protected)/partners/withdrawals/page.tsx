"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Banknote, Check, History, Loader2, ReceiptIndianRupee, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatDate, formatINR, saRequest } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, PRIMARY_CTA } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { Detail, FilterTabs, PaginationBar, PartnerStatus, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { FormField } from "@/components/partners/admin/forms";

interface Row {
  _id: string;
  requestNo: string;
  influencerId: { _id: string; name: string; email: string } | null;
  amount: number;
  method: "upi" | "bank";
  payout: { upi: string; bankAccountName: string; bankAccountNumber: string; bankIfsc: string; bankName: string; pan: string; gst: string };
  note: string;
  status: string;
  adminNote: string;
  transactionRef: string;
  history: { status: string; at: string; byName: string; note: string }[];
  createdAt: string;
  paidAt: string | null;
}

type StatusFilter = "all" | "pending" | "approved" | "paid" | "rejected";
type Action = { row: Row; action: "approve" | "reject" | "mark_paid" | "history" } | null;

// Super Admin > Partner Management > Withdraw Requests
export default function WithdrawalsPage() {
  return (
    <Suspense fallback={null}>
      <WithdrawalsView />
    </Suspense>
  );
}

function WithdrawalsView() {
  const params = useSearchParams();
  const initial = params.get("status") as StatusFilter | null;
  const [status, setStatus] = useState<StatusFilter>(initial && ["pending", "approved", "paid", "rejected"].includes(initial) ? initial : "all");
  const [page, setPage] = useState(1);
  const list = usePagedList<Row, { totals: Record<string, { count: number; amount: number }> }>("/superadmin/partners/withdrawals", { status: status === "all" ? undefined : status, page });
  const [action, setAction] = useState<Action>(null);
  const t = list.extra.totals ?? {};

  const columns: Column<Row>[] = [
    { id: "no", header: "Request", pinned: true, cell: (r) => <span className="font-semibold">{r.requestNo}</span>, csv: (r) => r.requestNo },
    {
      id: "partner",
      header: "Partner",
      cell: (r) => (r.influencerId ? <Link href={`/super-admin/partners/influencers/${r.influencerId._id}`} className="font-semibold hover:text-primary">{r.influencerId.name}</Link> : "—"),
      csv: (r) => r.influencerId?.name ?? "",
    },
    { id: "amount", header: "Amount", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => <b>{formatINR(r.amount)}</b>, csv: (r) => r.amount },
    {
      id: "method",
      header: "Pay to",
      cell: (r) => (
        <span className="text-[12.5px]">
          {r.method === "upi" ? "UPI" : "Bank"}
          <span className="block text-muted-foreground">{r.method === "upi" ? r.payout.upi : `${r.payout.bankName || "Account"} ••${r.payout.bankAccountNumber.slice(-4)}`}</span>
        </span>
      ),
      csv: (r) => (r.method === "upi" ? `UPI ${r.payout.upi}` : `Bank ${r.payout.bankAccountNumber} ${r.payout.bankIfsc}`),
    },
    { id: "date", header: "Requested", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span>, csv: (r) => formatDate(r.createdAt) },
    { id: "status", header: "Status", cell: (r) => <PartnerStatus status={r.status} />, csv: (r) => r.status },
    { id: "ref", header: "Transaction ref", cell: (r) => r.transactionRef || <span className="text-muted-foreground">—</span>, csv: (r) => r.transactionRef },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="ghost" className="rounded-lg" onClick={() => setAction({ row: r, action: "history" })} aria-label={`History of ${r.requestNo}`}><History /></Button>
          {(r.status === "pending" || r.status === "approved") && (
            <Button size="sm" variant="outline" className="rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setAction({ row: r, action: "reject" })}><X /> Reject</Button>
          )}
          {r.status === "pending" && <Button size="sm" className="rounded-lg" onClick={() => setAction({ row: r, action: "approve" })}><Check /> Approve</Button>}
          {r.status === "approved" && <Button size="sm" className="rounded-lg" onClick={() => setAction({ row: r, action: "mark_paid" })}><ReceiptIndianRupee /> Mark paid</Button>}
        </div>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader title="Withdraw Requests" description="Approve a request, pay the partner, then mark it paid with the transaction reference." icon={Banknote} />
      <AdminPanel bodyClassName="p-0">
        <Toolbar>
          <FilterTabs
            label="Filter by status"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[
              { value: "all", label: "All" },
              { value: "pending", label: "Pending", count: t.pending?.count ?? 0 },
              { value: "approved", label: "Approved", count: t.approved?.count ?? 0 },
              { value: "paid", label: "Paid", count: t.paid?.count ?? 0 },
              { value: "rejected", label: "Rejected", count: t.rejected?.count ?? 0 },
            ]}
          />
          <ExportButton onClick={() => exportCsv(list.rows, columns, "withdrawals.csv")} disabled={!list.rows.length} />
        </Toolbar>
        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : (
          <DataTable
            columns={columns}
            rows={list.rows}
            rowKey={(r) => r._id}
            loading={list.firstLoad}
            minWidth={960}
            empty={<EmptyBlock icon={Banknote} title="No withdrawal requests" description="Partners request payouts from their portal once they have an approved balance." />}
          />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
      <WithdrawalActionDialog action={action} onClose={() => setAction(null)} onDone={list.reload} />
    </div>
  );
}

function WithdrawalActionDialog({ action, onClose, onDone }: { action: Action; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [ref, setRef] = useState("");
  const [saving, setSaving] = useState(false);
  const [prev, setPrev] = useState<Action>(null);
  if (action !== prev) {
    setPrev(action);
    setNote("");
    setRef("");
  }
  const row = action?.row;
  const kind = action?.action;

  const submit = async () => {
    if (!row || !kind || kind === "history") return;
    setSaving(true);
    try {
      const body = kind === "mark_paid" ? { action: kind, transactionRef: ref, note } : { action: kind, note };
      const json = await saRequest(`/superadmin/partners/withdrawals/${row._id}`, { method: "PATCH", body });
      toast.success(json.message);
      onDone();
      onClose();
    } catch (err) {
      toast.error("Couldn't update the request", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  const title = { approve: "Approve withdrawal", reject: "Reject withdrawal", mark_paid: "Mark as paid", history: "Request history" }[kind ?? "history"];
  const disabled = saving || (kind === "reject" && note.trim().length < 3) || (kind === "mark_paid" && ref.trim().length < 3);

  return (
    <Dialog open={!!action} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle className="font-heading text-[17px] font-bold">{title} · {row?.requestNo}</DialogTitle>
        <DialogDescription className="text-[12.5px]">{row?.influencerId?.name} · {row ? formatINR(row.amount) : ""}</DialogDescription>

        {row && kind !== "history" && kind !== "reject" && (
          <dl className="grid grid-cols-2 gap-3 rounded-xl bg-muted/50 p-4">
            {row.method === "upi" ? (
              <Detail label="UPI ID" className="col-span-2">{row.payout.upi}</Detail>
            ) : (
              <>
                <Detail label="Account name">{row.payout.bankAccountName}</Detail>
                <Detail label="Bank">{row.payout.bankName}</Detail>
                <Detail label="Account number">{row.payout.bankAccountNumber}</Detail>
                <Detail label="IFSC">{row.payout.bankIfsc}</Detail>
              </>
            )}
            <Detail label="PAN">{row.payout.pan}</Detail>
            <Detail label="GST">{row.payout.gst}</Detail>
            {row.note && <Detail label="Partner's note" className="col-span-2">{row.note}</Detail>}
          </dl>
        )}

        {kind === "history" ? (
          <ol className="space-y-3">
            {row?.history.map((h, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />
                <div className="min-w-0 text-[13px]">
                  <p className="flex flex-wrap items-center gap-2"><PartnerStatus status={h.status} /> <span className="text-muted-foreground">{formatDate(h.at)} · {h.byName}</span></p>
                  {h.note && <p className="mt-1 text-muted-foreground">{h.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="space-y-4">
            {kind === "mark_paid" && (
              <FormField label="Transaction reference (UTR)" htmlFor="wd-ref" hint="Shown to the partner and kept in the history.">
                <Input id="wd-ref" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={80} className="h-10 rounded-xl" autoFocus />
              </FormField>
            )}
            <FormField label={kind === "reject" ? "Reason (sent to the partner)" : "Note (optional)"} htmlFor="wd-note">
              <Textarea id="wd-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} className="rounded-xl" />
            </FormField>
            {kind === "reject" && <p className="text-[12px] text-muted-foreground">The amount goes back to the partner&apos;s available balance.</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
              <Button className={kind === "reject" ? "rounded-xl bg-destructive text-white hover:bg-destructive/90" : PRIMARY_CTA} onClick={submit} disabled={disabled}>
                {saving && <Loader2 className="animate-spin" />} {kind === "approve" ? "Approve" : kind === "reject" ? "Reject" : "Mark paid"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
