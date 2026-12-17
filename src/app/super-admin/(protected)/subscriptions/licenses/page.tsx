"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, KeyRound, MoreHorizontal, PlayCircle, ShieldOff, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { CYCLE_LABELS, formatMoney } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, KpiCard } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { LicenseStatus, fmtDate } from "@/components/subscriptions/shared/status";
import { ExtendLicenseDialog, ReasonDialog } from "@/components/subscriptions/admin/ActionDialogs";
import type { LicenseRecord } from "@/components/subscriptions/shared/types";

type Tab = "all" | "active" | "expiring" | "expired" | "revoked" | "refunded";

export default function LicensesPage() {
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<LicenseRecord, { counts?: Record<string, number> }>("/superadmin/subscriptions/licenses", { status: tab === "all" ? undefined : tab, q, page });
  const counts = list.extra.counts ?? {};
  const [revoking, setRevoking] = useState<LicenseRecord | null>(null);
  const [extending, setExtending] = useState<LicenseRecord | null>(null);

  const act = async (l: LicenseRecord, body: Record<string, unknown>) => {
    try {
      const res = await saRequest(`/superadmin/subscriptions/licenses/${l._id}`, { method: "PATCH", body });
      toast.success(res.message);
      setRevoking(null);
      setExtending(null);
      list.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    }
  };

  const daysLeft = (d: string | null) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000) : null);
  const columns: Column<LicenseRecord>[] = [
    { id: "license", header: "License", pinned: true, csv: (l) => l.licenseNo, cell: (l) => <div><p className="font-semibold">{l.featureName}</p><p className="font-mono text-[11.5px] text-muted-foreground">{l.licenseNo}</p></div> },
    { id: "school", header: "School", csv: (l) => l.schoolName, cell: (l) => <Link href={`/super-admin/subscriptions/schools/${l.schoolId}`} className="font-medium hover:text-primary">{l.schoolName}</Link> },
    { id: "source", header: "Source", csv: (l) => l.source, cell: (l) => <span className="text-[12.5px]">{l.source === "manual" ? `Granted · ${l.createdByName}` : `${CYCLE_LABELS[l.billingCycle] ?? l.billingCycle} · ${formatMoney(l.price)}`}</span> },
    { id: "start", header: "Start", csv: (l) => fmtDate(l.startDate), cell: (l) => fmtDate(l.startDate) },
    {
      id: "end",
      header: "Expiry",
      csv: (l) => (l.endDate ? fmtDate(l.endDate) : "No end"),
      cell: (l) => {
        const d = daysLeft(l.endDate);
        return l.endDate ? (
          <div>
            <p>{fmtDate(l.endDate)}</p>
            {l.status === "active" && d != null && <p className={cn("text-[11.5px]", d <= 15 ? "text-warning" : "text-muted-foreground")}>{d <= 0 ? "Ends today" : `${d} days left`}</p>}
          </div>
        ) : (
          <span className="text-muted-foreground">No end</span>
        );
      },
    },
    { id: "txn", header: "Transaction", csv: (l) => l.transactionNo, cell: (l) => <span className="font-mono text-[12px]">{l.transactionNo || "—"}</span> },
    { id: "invoice", header: "Invoice", csv: (l) => l.invoiceNo, cell: (l) => (l.invoiceId ? <Link href={`/super-admin/subscriptions/invoices/${l.invoiceId}`} className="font-mono text-[12px] text-primary hover:underline">{l.invoiceNo}</Link> : "—") },
    { id: "order", header: "Order", defaultHidden: true, csv: (l) => l.orderNo, cell: (l) => l.orderNo || "—" },
    { id: "status", header: "Status", csv: (l) => l.status, cell: (l) => <LicenseStatus status={l.status} /> },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (l) =>
        l.status === "refunded" ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Actions for ${l.licenseNo}`} />}><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44 rounded-xl">
              <DropdownMenuGroup>
                {(l.status === "active" || l.status === "expired") && <DropdownMenuItem onClick={() => setExtending(l)}><CalendarClock /> Extend / renew</DropdownMenuItem>}
                {l.status === "revoked" && <DropdownMenuItem onClick={() => act(l, { action: "reactivate" })}><PlayCircle /> Reactivate</DropdownMenuItem>}
                {l.status === "active" && <DropdownMenuItem variant="destructive" onClick={() => setRevoking(l)}><ShieldOff /> Revoke</DropdownMenuItem>}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Licenses" description="Add-on features licensed to each school, with dates, transaction and invoice." icon={KeyRound} />
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Active licenses" value={counts.active ?? 0} icon={KeyRound} tone="success" loading={list.firstLoad} />
        <KpiCard label="Expired" value={counts.expired ?? 0} icon={Timer} tone="warning" loading={list.firstLoad} />
        <KpiCard label="Revoked or refunded" value={(counts.revoked ?? 0) + (counts.refunded ?? 0)} icon={ShieldOff} tone="danger" loading={list.firstLoad} />
      </div>
      <AdminPanel>
        <Toolbar>
          <FilterTabs label="License status" value={tab} onChange={(v) => { setTab(v); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "active", label: "Active", count: counts.active }, { value: "expiring", label: "Ending in 30 days" }, { value: "expired", label: "Expired", count: counts.expired }, { value: "revoked", label: "Revoked", count: counts.revoked }, { value: "refunded", label: "Refunded", count: counts.refunded }]} />
          <div className="flex flex-1 items-center justify-end gap-2">
            <SearchBox placeholder="License, school, feature, invoice" onSearch={(v) => { setQ(v); setPage(1); }} className="max-w-xs" />
            <ExportButton onClick={() => exportCsv(list.rows, columns, "licenses.csv")} disabled={!list.rows.length} />
          </div>
        </Toolbar>
        {list.error ? <ErrorBlock message={list.error} onRetry={list.reload} /> : <DataTable columns={columns.filter((c) => !c.defaultHidden)} rows={list.rows} rowKey={(l) => l._id} loading={list.loading && list.firstLoad} minWidth={1080} empty={<EmptyBlock icon={KeyRound} title="No licenses" description="Licenses are created when schools buy add-ons or you grant one." />} />}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
      {revoking && <ReasonDialog open onOpenChange={(o) => !o && setRevoking(null)} title={`Revoke ${revoking.featureName}?`} description={`${revoking.schoolName} loses this feature immediately.`} label="Revoke license" onSubmit={(reason) => act(revoking, { action: "revoke", reason })} />}
      {extending && <ExtendLicenseDialog open onOpenChange={(o) => !o && setExtending(null)} current={extending.endDate} featureName={extending.featureName} onSubmit={(endDate) => act(extending, { action: "extend", endDate })} />}
    </div>
  );
}
