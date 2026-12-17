"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeIndianRupee, CreditCard, Undo2, Wallet } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS, formatMoney, type PaymentMethod } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, KpiCard, StatusPill } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { fmtDate } from "@/components/subscriptions/shared/status";
import type { PaymentRecord } from "@/components/subscriptions/shared/types";

type Purpose = "all" | "subscription" | "renewal" | "addon";
const PURPOSE_LABEL: Record<string, string> = { subscription: "Subscription", renewal: "Renewal", addon: "Add-on" };

export default function PaymentsPage() {
  const [purpose, setPurpose] = useState<Purpose>("all");
  const [method, setMethod] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<PaymentRecord, { totals?: { captured: number; capturedCount: number; refunded: number; refundedCount: number } }>("/superadmin/subscriptions/payments", {
    purpose: purpose === "all" ? undefined : purpose,
    method: method === "all" ? undefined : method,
    from,
    to,
    q,
    page,
  });
  const t = list.extra.totals;

  const columns: Column<PaymentRecord>[] = [
    { id: "txn", header: "Transaction", pinned: true, csv: (p) => p.txnNo, cell: (p) => <div><p className="font-mono font-semibold">{p.txnNo}</p><p className="text-[11.5px] text-muted-foreground">{fmtDate(p.paidAt, true)}</p></div> },
    { id: "school", header: "School", csv: (p) => p.schoolName, cell: (p) => <Link href={`/super-admin/subscriptions/schools/${p.schoolId}`} className="font-medium hover:text-primary">{p.schoolName}</Link> },
    { id: "purpose", header: "For", csv: (p) => PURPOSE_LABEL[p.purpose], cell: (p) => <span className="text-[12.5px]">{PURPOSE_LABEL[p.purpose]}{p.orderNo ? <span className="font-mono text-muted-foreground"> · {p.orderNo}</span> : p.invoiceNo ? <span className="font-mono text-muted-foreground"> · {p.invoiceNo}</span> : null}</span> },
    { id: "method", header: "Method", csv: (p) => PAYMENT_METHOD_LABELS[p.method as PaymentMethod] ?? p.method, cell: (p) => PAYMENT_METHOD_LABELS[p.method as PaymentMethod] ?? p.method },
    { id: "reference", header: "Reference", csv: (p) => p.gatewayPaymentId || p.reference, cell: (p) => <span className="font-mono text-[12px] break-all">{p.gatewayPaymentId || p.reference || "—"}</span> },
    { id: "verified", header: "Verified", defaultHidden: true, csv: (p) => p.verifiedBy, cell: (p) => p.verifiedBy },
    { id: "by", header: "Recorded by", defaultHidden: true, csv: (p) => p.recordedByName, cell: (p) => p.recordedByName },
    { id: "amount", header: "Amount", csv: (p) => p.amount, className: "text-right tabular-nums", headerClassName: "text-right", cell: (p) => <span className="font-semibold">{formatMoney(p.amount, { decimals: true })}</span> },
    { id: "status", header: "Status", csv: (p) => p.status, cell: (p) => <StatusPill label={p.status === "refunded" ? "Refunded" : "Captured"} tone={p.status === "refunded" ? "danger" : "success"} /> },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Payments" description="Every subscription, renewal and add-on payment: online through Razorpay or recorded by hand." icon={CreditCard} />
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Collected (this filter)" value={t ? formatMoney(t.captured) : "—"} icon={Wallet} tone="success" loading={list.firstLoad} hint={t ? `${t.capturedCount} payment${t.capturedCount === 1 ? "" : "s"}` : undefined} />
        <KpiCard label="Refunded" value={t ? formatMoney(t.refunded) : "—"} icon={Undo2} tone="danger" loading={list.firstLoad} hint={t ? `${t.refundedCount} refund${t.refundedCount === 1 ? "" : "s"}` : undefined} />
        <KpiCard label="Average payment" value={t ? formatMoney(t.capturedCount ? t.captured / t.capturedCount : 0) : "—"} icon={BadgeIndianRupee} tone="primary" loading={list.firstLoad} hint="Captured payments only" />
      </div>
      <AdminPanel>
        <Toolbar>
          <FilterTabs label="Payment purpose" value={purpose} onChange={(v) => { setPurpose(v); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "subscription", label: "Subscriptions" }, { value: "renewal", label: "Renewals" }, { value: "addon", label: "Add-ons" }]} />
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            <Select value={method} onValueChange={(v) => { if (v) { setMethod(v); setPage(1); } }}>
              <SelectTrigger aria-label="Payment method" className="h-10 w-44 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All methods</SelectItem>
                {PAYMENT_METHODS.map((m) => <SelectItem key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input type="date" aria-label="From date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="h-10 w-40 rounded-xl" />
            <Input type="date" aria-label="To date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="h-10 w-40 rounded-xl" />
            <SearchBox placeholder="Txn, school, reference" onSearch={(v) => { setQ(v); setPage(1); }} className="max-w-xs" />
            <ExportButton onClick={() => exportCsv(list.rows, columns, "subscription-payments.csv")} disabled={!list.rows.length} />
          </div>
        </Toolbar>
        {list.error ? <ErrorBlock message={list.error} onRetry={list.reload} /> : <DataTable columns={columns.filter((c) => !c.defaultHidden)} rows={list.rows} rowKey={(p) => p._id} loading={list.loading && list.firstLoad} minWidth={980} empty={<EmptyBlock icon={CreditCard} title="No payments" description="Payments appear here as schools pay or you record them." />} />}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
    </div>
  );
}
