"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, BadgeIndianRupee, Ban, CheckCircle2, Eye, Loader2, Receipt, RotateCw, ShoppingCart, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { CYCLE_LABELS, ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS, formatMoney, type OrderStatus, type PaymentMethod } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, PRIMARY_CTA } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { LicenseStatus, OrderStatusPill, fmtDate } from "@/components/subscriptions/shared/status";
import { ReasonDialog, RecordPaymentDialog } from "@/components/subscriptions/admin/ActionDialogs";
import type { InvoiceRecord, LicenseRecord, OrderRecord, PaymentRecord } from "@/components/subscriptions/shared/types";

type Tab = "all" | "open" | OrderStatus;
const TABS: { value: Tab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "payment_pending", label: "Payment pending" },
  { value: "pending", label: "Awaiting payment" },
  { value: "activated", label: "Activated" },
  { value: "cancelled", label: "Cancelled" },
  { value: "refunded", label: "Refunded" },
];

function OrdersInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<OrderRecord, { counts?: Record<string, number> }>("/superadmin/subscriptions/orders", { status: tab, q, page });
  const openId = sp.get("open");
  const counts = list.extra.counts ?? {};
  const total = Object.values(counts).reduce((s, n) => s + n, 0);
  const setOpen = (id: string | null) => router.replace(id ? `${pathname}?open=${id}` : pathname, { scroll: false });

  const columns: Column<OrderRecord>[] = [
    { id: "order", header: "Order", pinned: true, csv: (o) => o.orderNo, cell: (o) => <div><p className="font-mono font-semibold">{o.orderNo}</p><p className="text-[11.5px] text-muted-foreground">{fmtDate(o.createdAt, true)}</p></div> },
    { id: "school", header: "School", csv: (o) => o.schoolName, cell: (o) => <Link href={`/super-admin/subscriptions/schools/${o.schoolId}`} className="font-medium hover:text-primary">{o.schoolName}</Link> },
    { id: "items", header: "Items", csv: (o) => o.items.map((i) => i.name).join("; "), cell: (o) => <span className="line-clamp-2 max-w-[260px] text-[12.5px]">{o.kind === "invoice" ? `Invoice payment · ${o.items[0]?.name ?? ""}` : o.items.map((i) => `${i.name} (${CYCLE_LABELS[i.billingCycle] ?? i.billingCycle})`).join(", ")}</span> },
    { id: "total", header: "Total", csv: (o) => o.total, className: "text-right tabular-nums", headerClassName: "text-right", cell: (o) => <span className="font-semibold">{formatMoney(o.total, { decimals: true })}</span> },
    { id: "gateway", header: "Via", defaultHidden: true, csv: (o) => o.gateway, cell: (o) => (o.gateway === "razorpay" ? "Razorpay" : "Manual") },
    {
      id: "status",
      header: "Status",
      csv: (o) => ORDER_STATUS_LABELS[o.status as OrderStatus] ?? o.status,
      cell: (o) => (
        <span className="inline-flex items-center gap-1.5">
          <OrderStatusPill status={o.status} />
          {o.lastError && <AlertTriangle className="h-4 w-4 text-destructive" aria-label={o.lastError} />}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (o) => (
        <Button variant="ghost" size="sm" className="h-8 rounded-lg" onClick={() => setOpen(o._id)} aria-label={`View order ${o.orderNo}`}>
          <Eye className="h-4 w-4" /> View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader title="Add-on Orders" description="Add-ons schools bought from the store, and invoices paid online. Paid orders activate on their own." icon={ShoppingCart} />
      <AdminPanel>
        <Toolbar>
          <FilterTabs
            label="Order status"
            value={tab}
            onChange={(v) => { setTab(v); setPage(1); }}
            options={TABS.map((t) => ({ ...t, count: t.value === "all" ? total : t.value === "open" ? (counts.pending ?? 0) + (counts.payment_pending ?? 0) + (counts.paid ?? 0) + (counts.verified ?? 0) : counts[t.value] ?? 0 }))}
          />
          <div className="flex flex-1 items-center justify-end gap-2">
            <SearchBox placeholder="Order, school, feature or payment id" onSearch={(v) => { setQ(v); setPage(1); }} className="max-w-xs" />
            <ExportButton onClick={() => exportCsv(list.rows, columns, "addon-orders.csv")} disabled={!list.rows.length} />
          </div>
        </Toolbar>
        {list.error ? <ErrorBlock message={list.error} onRetry={list.reload} /> : <DataTable columns={columns.filter((c) => !c.defaultHidden)} rows={list.rows} rowKey={(o) => o._id} loading={list.loading && list.firstLoad} minWidth={920} empty={<EmptyBlock icon={ShoppingCart} title="No orders" description="Add-on purchases from schools appear here." />} />}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
      <OrderSheet id={openId} onClose={() => setOpen(null)} onChanged={list.reload} />
    </div>
  );
}

type OrderDetail = OrderRecord & { payment: PaymentRecord | null; invoice: InvoiceRecord | null; licenses: LicenseRecord[] };

function OrderSheet({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const [order, setOrder] = useState<{ id: string; data: OrderDetail | null; error: string } | null>(null);
  const [nonce, setNonce] = useState(0);
  const [dialog, setDialog] = useState<null | "pay" | "cancel" | "refund">(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    saRequest(`/superadmin/subscriptions/orders/${id}`)
      .then((r) => !cancelled && setOrder({ id, data: r.data, error: "" }))
      .catch((e) => !cancelled && setOrder({ id, data: null, error: e instanceof Error ? e.message : "Failed to load." }));
    return () => {
      cancelled = true;
    };
  }, [id, nonce]);

  const o = order?.id === id ? order.data : null;
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await saRequest(`/superadmin/subscriptions/orders/${id}`, { method: "PATCH", body });
      toast.success(res.message);
      setDialog(null);
      setNonce((n) => n + 1);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={!!id} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {!o ? (
          <div className="space-y-3 p-6">
            {order?.id === id && order?.error ? <ErrorBlock message={order.error} /> : <><SheetTitle className="sr-only">Loading order</SheetTitle><Skeleton className="h-8 w-48" /><Skeleton className="h-40 w-full" /><Skeleton className="h-40 w-full" /></>}
          </div>
        ) : (
          <>
            <header className="border-b border-border/60 px-6 pt-6 pb-4 pr-12">
              <p className="text-[12px] text-muted-foreground">{o.kind === "invoice" ? "Invoice payment" : "Add-on order"} · {fmtDate(o.createdAt, true)}</p>
              <SheetTitle className="mt-1 font-mono text-[19px] font-bold">{o.orderNo}</SheetTitle>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <OrderStatusPill status={o.status} />
                <span className="text-[12.5px] text-muted-foreground">by {o.placedByName || "school"} · <Link href={`/super-admin/subscriptions/schools/${o.schoolId}`} className="font-medium text-primary hover:underline">{o.schoolName}</Link></span>
              </div>
              {o.lastError && <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-destructive/8 p-3 text-[12.5px] text-destructive ring-1 ring-destructive/20"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{o.lastError}</p>}
            </header>

            <section className="px-6 py-5">
              <h3 className="mb-2 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">Items</h3>
              <ul className="divide-y divide-border/60 rounded-xl ring-1 ring-border/60">
                {o.items.map((i, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                    <span><span className="font-semibold">{i.name}</span>{i.billingCycle && <span className="text-muted-foreground"> · {CYCLE_LABELS[i.billingCycle] ?? i.billingCycle}</span>}</span>
                    <span className="tabular-nums">{formatMoney(i.unitPrice, { decimals: true })}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 space-y-1.5 text-[13px]">
                <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{formatMoney(o.subtotal, { decimals: true })}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Tax ({o.taxPercent}%)</dt><dd className="tabular-nums">{formatMoney(o.taxAmount, { decimals: true })}</dd></div>
                <div className="flex justify-between border-t border-border pt-2 text-[15px] font-bold"><dt>Total</dt><dd className="tabular-nums">{formatMoney(o.total, { decimals: true })}</dd></div>
              </dl>
            </section>

            <section className="border-t border-border/60 px-6 py-5">
              <h3 className="mb-2 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">Payment</h3>
              {o.payment ? (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                  <dt className="text-muted-foreground">Transaction</dt><dd className="font-mono">{o.payment.txnNo}</dd>
                  <dt className="text-muted-foreground">Method</dt><dd>{PAYMENT_METHOD_LABELS[o.payment.method as PaymentMethod] ?? o.payment.method}</dd>
                  <dt className="text-muted-foreground">Reference</dt><dd className="break-all font-mono text-[12px]">{o.payment.gatewayPaymentId || o.payment.reference || "—"}</dd>
                  <dt className="text-muted-foreground">Verified by</dt><dd className="capitalize">{o.payment.verifiedBy === "signature" ? "Checkout signature" : o.payment.verifiedBy}</dd>
                  <dt className="text-muted-foreground">Paid</dt><dd>{fmtDate(o.payment.paidAt, true)}</dd>
                </dl>
              ) : (
                <p className="text-[13px] text-muted-foreground">{o.gateway === "razorpay" ? `Waiting for Razorpay (order ${o.razorpayOrderId}).` : "No payment yet. Record it once the school pays offline."}</p>
              )}
              {o.invoice && (
                <Link href={`/super-admin/subscriptions/invoices/${o.invoice._id}`} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline">
                  <Receipt className="h-4 w-4" /> Invoice {o.invoice.invoiceNo}
                </Link>
              )}
            </section>

            {o.licenses.length > 0 && (
              <section className="border-t border-border/60 px-6 py-5">
                <h3 className="mb-2 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">Licenses</h3>
                <ul className="space-y-2">
                  {o.licenses.map((l) => (
                    <li key={l._id} className="flex items-center justify-between gap-3 text-[13px]">
                      <span><span className="font-semibold">{l.featureName}</span> <span className="text-muted-foreground">· until {l.endDate ? fmtDate(l.endDate) : "no end"}</span></span>
                      <LicenseStatus status={l.status} />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="border-t border-border/60 px-6 py-5">
              <h3 className="mb-3 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">Timeline</h3>
              <ol className="space-y-3">
                {[...o.timeline].reverse().map((e, i) => (
                  <li key={i} className="flex gap-3 text-[13px]">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />
                    <div>
                      <p className="font-medium">{ORDER_STATUS_LABELS[e.status as OrderStatus] ?? e.status}{e.note ? <span className="font-normal text-muted-foreground"> · {e.note}</span> : null}</p>
                      <p className="text-[11.5px] text-muted-foreground">{fmtDate(e.at, true)}{e.by ? ` · ${e.by}` : ""}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {o.cancelReason && <p className="mt-3 text-[12.5px] text-muted-foreground">Reason: {o.cancelReason}</p>}
            </section>

            <footer className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-border/60 bg-card/95 px-6 py-4 backdrop-blur">
              {(o.status === "pending" || o.status === "payment_pending") && (
                <>
                  <Button variant="outline" className="h-10 rounded-xl text-destructive hover:text-destructive" onClick={() => setDialog("cancel")}><Ban className="h-4 w-4" /> Cancel order</Button>
                  <Button className={cn("h-10 px-4", PRIMARY_CTA)} onClick={() => setDialog("pay")}><BadgeIndianRupee className="h-4 w-4" /> Record payment & activate</Button>
                </>
              )}
              {(o.status === "paid" || o.status === "verified") && (
                <Button className={cn("h-10 px-4", PRIMARY_CTA)} disabled={busy} onClick={() => act({ action: "activate" })}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCw className="h-4 w-4" />} Activate now
                </Button>
              )}
              {["paid", "verified", "activated"].includes(o.status) && (
                <Button variant="outline" className="h-10 rounded-xl" onClick={() => setDialog("refund")}><Undo2 className="h-4 w-4" /> Mark refunded</Button>
              )}
              {o.status === "activated" && <span className="mr-auto inline-flex items-center gap-1.5 self-center text-[12.5px] font-medium text-success"><CheckCircle2 className="h-4 w-4" /> Activated {fmtDate(o.activatedAt, true)}</span>}
            </footer>

            {dialog === "pay" && <RecordPaymentDialog open onOpenChange={(v) => !v && setDialog(null)} title={`Record payment for ${o.orderNo}`} amount={o.total} note="Features activate right after." onSubmit={(p) => act({ action: "mark_paid", ...p })} />}
            {dialog === "cancel" && <ReasonDialog open onOpenChange={(v) => !v && setDialog(null)} title={`Cancel ${o.orderNo}?`} label="Cancel order" onSubmit={(reason) => act({ action: "cancel", reason })} />}
            {dialog === "refund" && <ReasonDialog open onOpenChange={(v) => !v && setDialog(null)} title={`Mark ${o.orderNo} refunded?`} description="Switches off this order's licenses and voids its invoice. Refund the money itself from the Razorpay dashboard or your bank." label="Mark refunded" onSubmit={(reason) => act({ action: "refund", reason })} />}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function AddonOrdersPage() {
  return (
    <Suspense>
      <OrdersInner />
    </Suspense>
  );
}
