"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight, Building2, CalendarClock, Layers, School } from "lucide-react";
import { cn } from "@/lib/utils";
import { CYCLE_LABELS, formatMoney } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, KpiCard } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { PayStatus, SubStatus, fmtDate } from "@/components/subscriptions/shared/status";

type StatusTab = "all" | "active" | "trial" | "expiring" | "expired" | "suspended" | "unpaid" | "none";

interface TenantRow {
  schoolId: string;
  schoolName: string;
  schoolCode: string;
  adminName: string;
  email: string;
  isActive: boolean;
  joinedAt: string | null;
  subscription: null | {
    packageName: string;
    billingCycle: string;
    months: number;
    negotiatedPrice: number;
    originalPrice: number;
    discountPercent: number;
    renewalDate: string;
    status: string;
    effectiveStatus: string;
    paymentStatus: string;
  };
}

const TABS: { value: StatusTab; label: string }[] = [
  { value: "all", label: "All schools" },
  { value: "active", label: "Active" },
  { value: "trial", label: "Trial" },
  { value: "expiring", label: "Renewing soon" },
  { value: "expired", label: "Expired" },
  { value: "suspended", label: "Suspended" },
  { value: "unpaid", label: "Payment due" },
  { value: "none", label: "No plan" },
];

function SchoolsInner() {
  const sp = useSearchParams();
  const initial = (TABS.find((t) => t.value === sp.get("status"))?.value ?? "all") as StatusTab;
  const [status, setStatus] = useState<StatusTab>(initial);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<TenantRow, { totals?: { schools: number; subscribed: number; unpaid: number; expiring: number } }>("/superadmin/subscriptions/tenants", { status, q, page });
  const totals = list.extra.totals;

  const days = (d: string) => Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000);

  const columns: Column<TenantRow>[] = [
    {
      id: "school",
      header: "School",
      pinned: true,
      csv: (r) => r.schoolName,
      cell: (r) => (
        <Link href={`/super-admin/subscriptions/schools/${r.schoolId}`} className="group flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><School className="h-4 w-4" /></span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-foreground group-hover:text-primary">{r.schoolName}</span>
            <span className="block truncate text-[12px] text-muted-foreground">{[r.schoolCode, r.email].filter(Boolean).join(" · ")}</span>
          </span>
        </Link>
      ),
    },
    { id: "package", header: "Package", csv: (r) => r.subscription?.packageName ?? "", cell: (r) => (r.subscription ? <span className="font-medium">{r.subscription.packageName}</span> : <span className="text-muted-foreground">No plan</span>) },
    {
      id: "price",
      header: "Price",
      csv: (r) => r.subscription?.negotiatedPrice ?? "",
      cell: (r) =>
        r.subscription ? (
          <div className="tabular-nums">
            <p className="font-semibold">{formatMoney(r.subscription.negotiatedPrice)} <span className="text-[11.5px] font-normal text-muted-foreground">/ {CYCLE_LABELS[r.subscription.billingCycle]?.toLowerCase() ?? `${r.subscription.months} mo`}</span></p>
            {r.subscription.discountPercent > 0 && (
              <p className="text-[11.5px] text-muted-foreground">
                <s>{formatMoney(r.subscription.originalPrice)}</s> <span className="font-semibold text-success">−{r.subscription.discountPercent}%</span>
              </p>
            )}
          </div>
        ) : (
          "—"
        ),
    },
    {
      id: "renewal",
      header: "Renewal",
      csv: (r) => (r.subscription ? fmtDate(r.subscription.renewalDate) : ""),
      cell: (r) => {
        if (!r.subscription) return "—";
        const d = days(r.subscription.renewalDate);
        return (
          <div>
            <p className="tabular-nums">{fmtDate(r.subscription.renewalDate)}</p>
            <p className={cn("text-[11.5px]", d < 0 ? "text-destructive" : d <= 30 ? "text-warning" : "text-muted-foreground")}>{d < 0 ? `${-d} days ago` : d === 0 ? "Today" : `in ${d} days`}</p>
          </div>
        );
      },
    },
    { id: "status", header: "Status", csv: (r) => r.subscription?.effectiveStatus ?? "none", cell: (r) => (r.subscription ? <SubStatus status={r.subscription.effectiveStatus} /> : <span className="text-[12px] text-muted-foreground">—</span>) },
    { id: "payment", header: "Payment", csv: (r) => r.subscription?.paymentStatus ?? "", cell: (r) => (r.subscription ? <PayStatus status={r.subscription.paymentStatus} /> : "—") },
    { id: "joined", header: "Joined", defaultHidden: true, csv: (r) => fmtDate(r.joinedAt), cell: (r) => fmtDate(r.joinedAt) },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (r) => (
        <Link href={`/super-admin/subscriptions/schools/${r.schoolId}`} className="inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[12.5px] font-semibold text-primary ring-1 ring-primary/25 transition-colors hover:bg-primary/5" aria-label={`Manage ${r.schoolName}`}>
          {r.subscription ? "Manage" : "Assign"} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      ),
    },
  ];
  const visible = columns.filter((c) => !c.defaultHidden);

  return (
    <div className="space-y-6">
      <AdminPageHeader title="School Subscriptions" description="Each school's package, negotiated price, renewal and payment status." icon={Building2} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Schools" value={totals?.schools ?? "—"} icon={School} tone="primary" loading={list.firstLoad} />
        <KpiCard label="On a package" value={totals?.subscribed ?? "—"} icon={Layers} tone="success" loading={list.firstLoad} hint={totals ? `${Math.max(0, totals.schools - totals.subscribed)} without one` : undefined} />
        <KpiCard label="Renewing in 30 days" value={totals?.expiring ?? "—"} icon={CalendarClock} tone="warning" loading={list.firstLoad} />
        <KpiCard label="Payment due" value={totals?.unpaid ?? "—"} icon={AlertTriangle} tone="danger" loading={list.firstLoad} />
      </div>
      <AdminPanel>
        <Toolbar>
          <FilterTabs label="Subscription status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={TABS} />
          <div className="flex flex-1 items-center justify-end gap-2">
            <SearchBox placeholder="Search schools" onSearch={(v) => { setQ(v); setPage(1); }} className="max-w-xs" />
            <ExportButton onClick={() => exportCsv(list.rows, columns, "school-subscriptions.csv")} disabled={!list.rows.length} />
          </div>
        </Toolbar>
        {list.error ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : (
          <DataTable columns={visible} rows={list.rows} rowKey={(r) => r.schoolId} loading={list.loading && list.firstLoad} minWidth={1000} empty={<EmptyBlock icon={Building2} title="No schools here" description={q ? "Try a different search." : "No school matches this filter."} />} />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
    </div>
  );
}

export default function SchoolSubscriptionsPage() {
  return (
    <Suspense>
      <SchoolsInner />
    </Suspense>
  );
}
