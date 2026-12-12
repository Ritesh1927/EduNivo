"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, CheckCheck, Coins, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatDate, formatINR, saRequest } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, PRIMARY_CTA } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { amountLabel, FilterTabs, PaginationBar, PartnerStatus, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";

interface Row {
  _id: string;
  influencerId: { _id: string; name: string } | null;
  schoolName: string;
  code: string;
  kind: "first_payment" | "renewal";
  baseAmount: number;
  commissionType: "flat" | "percentage";
  rate: number;
  amount: number;
  paidAmount: number;
  status: string;
  createdAt: string;
}

type StatusFilter = "all" | "pending" | "approved" | "paid" | "rejected";

// Super Admin > Partner Management > Commissions
export default function CommissionsPage() {
  return (
    <Suspense fallback={null}>
      <CommissionsView />
    </Suspense>
  );
}

function CommissionsView() {
  const params = useSearchParams();
  const initial = params.get("status") as StatusFilter | null;
  const influencerId = params.get("influencerId") ?? undefined;
  const [status, setStatus] = useState<StatusFilter>(initial && ["pending", "approved", "paid", "rejected"].includes(initial) ? initial : "all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<Row, { totals: Record<string, { count: number; amount: number }> }>("/superadmin/partners/commissions", { status: status === "all" ? undefined : status, search, page, influencerId });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Row | null>(null);

  const totals = list.extra.totals ?? {};
  const pendingRows = list.rows.filter((r) => r.status === "pending");

  const approve = async (ids: string[]) => {
    setWorking(ids.length === 1 ? ids[0] : "bulk");
    try {
      const json = ids.length === 1
        ? await saRequest(`/superadmin/partners/commissions/${ids[0]}`, { method: "PATCH", body: { action: "approve" } })
        : await saRequest("/superadmin/partners/commissions", { method: "POST", body: { action: "approve_many", ids } });
      toast.success(json.message);
      setSelected(new Set());
      list.reload();
    } catch (err) {
      toast.error("Couldn't approve", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setWorking(null);
    }
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allPendingSelected = pendingRows.length > 0 && pendingRows.every((r) => selected.has(r._id));

  const columns: Column<Row>[] = [
    {
      id: "select",
      header: "",
      pinned: true,
      headerClassName: "w-10",
      cell: (r) =>
        r.status === "pending" ? (
          <input type="checkbox" checked={selected.has(r._id)} onChange={() => toggle(r._id)} aria-label={`Select commission for ${r.schoolName}`} className="h-4 w-4 accent-[var(--primary)]" />
        ) : null,
    },
    { id: "partner", header: "Partner", cell: (r) => (r.influencerId ? <Link href={`/super-admin/partners/influencers/${r.influencerId._id}`} className="font-semibold hover:text-primary">{r.influencerId.name}</Link> : "—"), csv: (r) => r.influencerId?.name ?? "" },
    { id: "school", header: "School", cell: (r) => <span>{r.schoolName}<span className="block text-[11.5px] text-muted-foreground">{r.code} · {r.kind === "renewal" ? "Renewal" : "First payment"}</span></span>, csv: (r) => r.schoolName },
    { id: "payment", header: "Payment", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => formatINR(r.baseAmount), csv: (r) => r.baseAmount },
    { id: "rate", header: "Rate", cell: (r) => amountLabel(r.commissionType, r.rate), csv: (r) => amountLabel(r.commissionType, r.rate) },
    { id: "amount", header: "Commission", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => <b>{formatINR(r.amount)}</b>, csv: (r) => r.amount },
    { id: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span>, csv: (r) => formatDate(r.createdAt) },
    { id: "status", header: "Status", cell: (r) => <PartnerStatus status={r.status} />, csv: (r) => r.status },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (r) =>
        r.status === "pending" ? (
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="outline" className="rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setRejectTarget(r)} aria-label={`Reject commission for ${r.schoolName}`}><X /></Button>
            <Button size="sm" className="rounded-lg" onClick={() => approve([r._id])} disabled={working === r._id}>
              {working === r._id ? <Loader2 className="animate-spin" /> : <Check />} Approve
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Commissions"
        description="Calculated automatically when a referred school pays. Approving credits the partner's wallet."
        icon={Coins}
        actions={
          selected.size > 0 ? (
            <Button className={PRIMARY_CTA} onClick={() => approve([...selected])} disabled={working === "bulk"}>
              {working === "bulk" ? <Loader2 className="animate-spin" /> : <CheckCheck />} Approve {selected.size} selected
            </Button>
          ) : undefined
        }
      />
      <AdminPanel bodyClassName="p-0">
        <Toolbar>
          <FilterTabs
            label="Filter by status"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
              setSelected(new Set());
            }}
            options={[
              { value: "all", label: "All" },
              { value: "pending", label: `Pending · ${formatINR(totals.pending?.amount ?? 0)}` },
              { value: "approved", label: `Approved · ${formatINR(totals.approved?.amount ?? 0)}` },
              { value: "paid", label: `Paid · ${formatINR(totals.paid?.amount ?? 0)}` },
              { value: "rejected", label: "Rejected" },
            ]}
          />
          <div className="flex items-center gap-2">
            {pendingRows.length > 0 && (
              <Button variant="outline" className="h-10 rounded-xl" onClick={() => setSelected(allPendingSelected ? new Set() : new Set(pendingRows.map((r) => r._id)))}>
                {allPendingSelected ? "Clear" : "Select pending"}
              </Button>
            )}
            <SearchBox
              placeholder="Search school or code…"
              onSearch={(q) => {
                setSearch(q);
                setPage(1);
              }}
            />
            <ExportButton onClick={() => exportCsv(list.rows, columns, "commissions.csv")} disabled={!list.rows.length} />
          </div>
        </Toolbar>
        {influencerId && (
          <p className="border-b border-border/60 bg-primary/[0.04] px-5 py-2 text-[12.5px] text-muted-foreground">
            Showing one partner&apos;s commissions. <Link href="/super-admin/partners/commissions" className="font-semibold text-primary hover:underline">Show all</Link>
          </p>
        )}
        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : (
          <DataTable
            columns={columns}
            rows={list.rows}
            rowKey={(r) => r._id}
            loading={list.firstLoad}
            minWidth={920}
            empty={<EmptyBlock icon={Coins} title="No commissions here" description="A commission appears when a school referred by a partner makes a payment." />}
          />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
      <RejectCommissionDialog target={rejectTarget} onClose={() => setRejectTarget(null)} onDone={list.reload} />
    </div>
  );
}

function RejectCommissionDialog({ target, onClose, onDone }: { target: Row | null; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [prev, setPrev] = useState<Row | null>(null);
  if (target !== prev) {
    setPrev(target);
    setReason("");
  }
  const submit = async () => {
    if (!target) return;
    setSaving(true);
    try {
      const json = await saRequest(`/superadmin/partners/commissions/${target._id}`, { method: "PATCH", body: { action: "reject", reason } });
      toast.success(json.message);
      onDone();
      onClose();
    } catch (err) {
      toast.error("Couldn't reject", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="font-heading text-[17px] font-bold">Reject {target ? formatINR(target.amount) : ""} commission?</DialogTitle>
        <DialogDescription className="text-[12.5px]">For {target?.schoolName}. The partner sees your reason.</DialogDescription>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} placeholder="e.g. Payment was refunded" className="rounded-xl" autoFocus />
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button className="rounded-xl bg-destructive text-white hover:bg-destructive/90" onClick={submit} disabled={saving || reason.trim().length < 3}>
            {saving && <Loader2 className="animate-spin" />} Reject
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
