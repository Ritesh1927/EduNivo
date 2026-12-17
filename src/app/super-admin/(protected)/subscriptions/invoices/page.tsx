"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Eye, MoreHorizontal, Receipt, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { saRequest } from "@/lib/superAdminApi";
import { formatMoney } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, KpiCard } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { InvoiceStatus, fmtDate } from "@/components/subscriptions/shared/status";
import { ReasonDialog, RecordPaymentDialog } from "@/components/subscriptions/admin/ActionDialogs";
import type { InvoiceRecord } from "@/components/subscriptions/shared/types";

type Tab = "all" | "due" | "overdue" | "paid" | "void";
const KIND: Record<string, string> = { subscription: "Subscription", renewal: "Renewal", addon: "Add-on" };

export default function InvoicesPage() {
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<InvoiceRecord, { totals?: Record<string, { amount: number; count: number }> }>("/superadmin/subscriptions/invoices", { status: tab === "all" ? undefined : tab, q, page });
  const totals = list.extra.totals ?? {};
  const [paying, setPaying] = useState<InvoiceRecord | null>(null);
  const [voiding, setVoiding] = useState<InvoiceRecord | null>(null);

  const act = async (inv: InvoiceRecord, body: Record<string, unknown>) => {
    try {
      const res = await saRequest(`/superadmin/subscriptions/invoices/${inv._id}`, { method: "PATCH", body });
      toast.success(res.message);
      setPaying(null);
      setVoiding(null);
      list.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    }
  };

  const columns: Column<InvoiceRecord>[] = [
    { id: "no", header: "Invoice", pinned: true, csv: (i) => i.invoiceNo, cell: (i) => <Link href={`/super-admin/subscriptions/invoices/${i._id}`} className="font-mono font-semibold hover:text-primary">{i.invoiceNo}</Link> },
    { id: "school", header: "Billed to", csv: (i) => i.billTo?.name, cell: (i) => <Link href={`/super-admin/subscriptions/schools/${i.schoolId}`} className="font-medium hover:text-primary">{i.billTo?.name || "—"}</Link> },
    { id: "kind", header: "Type", csv: (i) => KIND[i.kind], cell: (i) => <span className="text-[12.5px]">{KIND[i.kind]}</span> },
    { id: "issued", header: "Issued", csv: (i) => fmtDate(i.issuedAt), cell: (i) => fmtDate(i.issuedAt) },
    { id: "due", header: "Due / paid", csv: (i) => fmtDate(i.paidAt || i.dueDate), cell: (i) => (i.status === "paid" ? <span className="text-muted-foreground">Paid {fmtDate(i.paidAt)}</span> : i.status === "due" ? fmtDate(i.dueDate) : "—") },
    { id: "total", header: "Total", csv: (i) => i.total, className: "text-right tabular-nums", headerClassName: "text-right", cell: (i) => <span className="font-semibold">{formatMoney(i.total, { decimals: true })}</span> },
    { id: "status", header: "Status", csv: (i) => i.status, cell: (i) => <InvoiceStatus status={i.status} dueDate={i.dueDate} /> },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (i) => (
        <div className="flex justify-end gap-1">
          <Link href={`/super-admin/subscriptions/invoices/${i._id}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted" aria-label={`View ${i.invoiceNo}`}><Eye className="h-4 w-4" /></Link>
          {i.status === "due" && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Actions for ${i.invoiceNo}`} />}><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44 rounded-xl">
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => setPaying(i)}><CheckCircle2 /> Mark paid</DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onClick={() => setVoiding(i)}><AlertTriangle /> Void</DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Invoices" description="Tax invoices for subscriptions, renewals and add-ons." icon={Receipt} />
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Paid" value={formatMoney(totals.paid?.amount ?? 0)} icon={Wallet} tone="success" loading={list.firstLoad} hint={`${totals.paid?.count ?? 0} invoices`} />
        <KpiCard label="Due" value={formatMoney(totals.due?.amount ?? 0)} icon={AlertTriangle} tone="warning" loading={list.firstLoad} hint={`${totals.due?.count ?? 0} invoices`} />
        <KpiCard label="Void" value={totals.void?.count ?? 0} icon={Receipt} tone="info" loading={list.firstLoad} />
      </div>
      <AdminPanel>
        <Toolbar>
          <FilterTabs label="Invoice status" value={tab} onChange={(v) => { setTab(v); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "due", label: "Due", count: totals.due?.count }, { value: "overdue", label: "Overdue" }, { value: "paid", label: "Paid", count: totals.paid?.count }, { value: "void", label: "Void", count: totals.void?.count }]} />
          <div className="flex flex-1 items-center justify-end gap-2">
            <SearchBox placeholder="Invoice no. or school" onSearch={(v) => { setQ(v); setPage(1); }} className="max-w-xs" />
            <ExportButton onClick={() => exportCsv(list.rows, columns, "invoices.csv")} disabled={!list.rows.length} />
          </div>
        </Toolbar>
        {list.error ? <ErrorBlock message={list.error} onRetry={list.reload} /> : <DataTable columns={columns} rows={list.rows} rowKey={(i) => i._id} loading={list.loading && list.firstLoad} minWidth={920} empty={<EmptyBlock icon={Receipt} title="No invoices" description="Invoices are created when you assign or renew a plan, and when schools buy add-ons." />} />}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
      {paying && <RecordPaymentDialog open onOpenChange={(o) => !o && setPaying(null)} title={`Record payment for ${paying.invoiceNo}`} amount={paying.total} onSubmit={(p) => act(paying, { action: "mark_paid", ...p })} />}
      {voiding && <ReasonDialog open onOpenChange={(o) => !o && setVoiding(null)} title={`Void ${voiding.invoiceNo}?`} description="It stays on record but can no longer be paid." label="Void invoice" onSubmit={(reason) => act(voiding, { action: "void", reason })} />}
    </div>
  );
}
