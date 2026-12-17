"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Loader2, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PaginationBar, usePagedList } from "@/components/partners/admin/kit";
import { schoolRequest } from "@/lib/subscriptions/client";
import { CYCLE_LABELS, PAYMENT_METHOD_LABELS, formatMoney } from "@/lib/subscriptions/options";
import { InvoiceStatus, OrderStatusPill, fmtDate } from "@/components/subscriptions/shared/status";
import { StatusPill } from "@/components/super-admin/ui";
import type { InvoiceRecord, OrderRecord, PaymentRecord } from "@/components/subscriptions/shared/types";

// Paged history lists on My Subscription. Each one loads only when its tab
// is opened (base-ui tab panels unmount while hidden).

const KIND_LABEL: Record<string, string> = { subscription: "Subscription", renewal: "Renewal", addon: "Add-on" };

function Shell({ loading, error, empty, emptyText, children, footer }: { loading: boolean; error: string; empty: boolean; emptyText: string; children: ReactNode; footer: ReactNode }) {
  if (error) return <p className="px-5 py-10 text-center text-sm text-destructive">{error}</p>;
  if (loading && empty)
    return (
      <div className="space-y-2 p-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-12 rounded-xl" />
        ))}
      </div>
    );
  if (empty)
    return (
      <div className="flex flex-col items-center gap-3 px-5 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/8 text-primary">
          <ReceiptText className="h-5 w-5" aria-hidden />
        </span>
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      </div>
    );
  return (
    <>
      <div className="overflow-x-auto">{children}</div>
      {footer}
    </>
  );
}

const th = "px-4 py-3 text-left text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground";
const td = "px-4 py-3.5 align-middle";

export function InvoicesTable({ onPay, payingId }: { onPay: (id: string) => void; payingId: string | null }) {
  const [page, setPage] = useState(1);
  const list = usePagedList<InvoiceRecord>("/subscription/invoices", { page }, schoolRequest);
  return (
    <Shell loading={list.loading} error={list.error} empty={list.rows.length === 0} emptyText="No invoices yet." footer={<PaginationBar pagination={list.pagination} onPage={setPage} />}>
      <table className="w-full min-w-[640px] text-sm">
        <thead className="border-b border-border/60">
          <tr>
            <th className={th}>Invoice</th>
            <th className={th}>For</th>
            <th className={th}>Issued</th>
            <th className={`${th} text-right`}>Amount</th>
            <th className={th}>Status</th>
            <th className={th}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {list.rows.map((inv) => (
            <tr key={inv._id} className="hover:bg-muted/40">
              <td className={td}>
                <Link href={`/dashboard/subscription/invoices/${inv._id}`} className="font-semibold text-primary hover:underline">
                  {inv.invoiceNo}
                </Link>
              </td>
              <td className={td}>
                <p className="font-medium">{KIND_LABEL[inv.kind] ?? inv.kind}</p>
                <p className="max-w-[220px] truncate text-xs text-muted-foreground">{inv.lines?.map((l) => l.description).join(", ")}</p>
              </td>
              <td className={`${td} whitespace-nowrap text-muted-foreground`}>{fmtDate(inv.issuedAt)}</td>
              <td className={`${td} text-right font-semibold tabular-nums`}>{formatMoney(inv.total, { decimals: true })}</td>
              <td className={td}>
                <InvoiceStatus status={inv.status} dueDate={inv.dueDate} />
              </td>
              <td className={`${td} text-right`}>
                {inv.status === "due" ? (
                  <Button size="sm" className="rounded-lg" disabled={!!payingId} onClick={() => onPay(inv._id)}>
                    {payingId === inv._id && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Pay now
                  </Button>
                ) : (
                  <Link href={`/dashboard/subscription/invoices/${inv._id}`} className="text-xs font-medium text-muted-foreground hover:text-foreground">
                    View
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Shell>
  );
}

export function TransactionsTable() {
  const [page, setPage] = useState(1);
  const list = usePagedList<PaymentRecord>("/subscription/transactions", { page }, schoolRequest);
  return (
    <Shell loading={list.loading} error={list.error} empty={list.rows.length === 0} emptyText="No payments recorded yet." footer={<PaginationBar pagination={list.pagination} onPage={setPage} />}>
      <table className="w-full min-w-[640px] text-sm">
        <thead className="border-b border-border/60">
          <tr>
            <th className={th}>Transaction</th>
            <th className={th}>Paid on</th>
            <th className={th}>Method</th>
            <th className={th}>Invoice</th>
            <th className={`${th} text-right`}>Amount</th>
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {list.rows.map((p) => (
            <tr key={p._id} className="hover:bg-muted/40">
              <td className={td}>
                <p className="font-semibold">{p.txnNo}</p>
                {(p.gatewayPaymentId || p.reference) && <p className="font-mono text-[11px] text-muted-foreground">{p.gatewayPaymentId || p.reference}</p>}
              </td>
              <td className={`${td} whitespace-nowrap text-muted-foreground`}>{fmtDate(p.paidAt, true)}</td>
              <td className={td}>{PAYMENT_METHOD_LABELS[p.method as keyof typeof PAYMENT_METHOD_LABELS] ?? p.method}</td>
              <td className={td}>
                {p.invoiceId ? (
                  <Link href={`/dashboard/subscription/invoices/${p.invoiceId}`} className="text-primary hover:underline">
                    {p.invoiceNo}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
              <td className={`${td} text-right font-semibold tabular-nums`}>{formatMoney(p.amount, { decimals: true })}</td>
              <td className={td}>
                <StatusPill label={p.status === "refunded" ? "Refunded" : "Successful"} tone={p.status === "refunded" ? "danger" : "success"} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Shell>
  );
}

export function OrdersTable() {
  const [page, setPage] = useState(1);
  const list = usePagedList<OrderRecord>("/subscription/orders", { page }, schoolRequest);
  return (
    <Shell loading={list.loading} error={list.error} empty={list.rows.length === 0} emptyText="You haven't placed any add-on orders yet." footer={<PaginationBar pagination={list.pagination} onPage={setPage} />}>
      <table className="w-full min-w-[640px] text-sm">
        <thead className="border-b border-border/60">
          <tr>
            <th className={th}>Order</th>
            <th className={th}>Placed</th>
            <th className={th}>Items</th>
            <th className={`${th} text-right`}>Total</th>
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {list.rows.map((o) => (
            <tr key={o._id} className="hover:bg-muted/40">
              <td className={`${td} font-semibold`}>{o.orderNo}</td>
              <td className={`${td} whitespace-nowrap text-muted-foreground`}>{fmtDate(o.createdAt, true)}</td>
              <td className={td}>
                <ul className="space-y-0.5">
                  {o.items.map((i, idx) => (
                    <li key={`${i.featureKey}-${idx}`} className="text-[13px]">
                      {i.name} {i.billingCycle && <span className="text-xs text-muted-foreground">· {CYCLE_LABELS[i.billingCycle] ?? i.billingCycle}</span>}
                    </li>
                  ))}
                </ul>
              </td>
              <td className={`${td} text-right font-semibold tabular-nums`}>{formatMoney(o.total, { decimals: true })}</td>
              <td className={td}>
                <OrderStatusPill status={o.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Shell>
  );
}
