"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, TicketPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, PartnerStatus, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { ApproveCodeRequestDialog, RejectCodeRequestDialog, type AdminCodeRequest } from "@/components/partners/admin/CodeRequestDialogs";
import { CODE_REQUEST_META, requestFacts } from "@/components/partners/shared/codeRequestMeta";

type StatusFilter = "pending" | "approved" | "rejected" | "cancelled" | "all";
const FILTERS: StatusFilter[] = ["pending", "approved", "rejected", "cancelled", "all"];

// Super Admin > Partner Management > Code Requests
export default function CodeRequestsPage() {
  return (
    <Suspense fallback={null}>
      <CodeRequestsView />
    </Suspense>
  );
}

function CodeRequestsView() {
  const params = useSearchParams();
  const initial = params.get("status") as StatusFilter | null;
  const [status, setStatus] = useState<StatusFilter>(initial && FILTERS.includes(initial) ? initial : "pending");
  const [page, setPage] = useState(1);
  const list = usePagedList<AdminCodeRequest, { totals: Record<string, number> }>("/superadmin/partners/code-requests", { status: status === "all" ? undefined : status, page });
  const [approve, setApprove] = useState<AdminCodeRequest | null>(null);
  const [reject, setReject] = useState<AdminCodeRequest | null>(null);
  const t = list.extra.totals ?? {};

  const columns: Column<AdminCodeRequest>[] = [
    {
      id: "partner",
      header: "Partner",
      pinned: true,
      cell: (r) =>
        r.influencerId ? (
          <div className="min-w-0">
            <Link href={`/super-admin/partners/influencers/${r.influencerId._id}`} className="font-semibold hover:text-primary">{r.influencerId.name}</Link>
            <p className="text-[12px] text-muted-foreground">{r.requestNo}</p>
          </div>
        ) : (
          <span className="text-muted-foreground">Deleted partner</span>
        ),
      csv: (r) => `${r.influencerId?.name ?? ""} (${r.requestNo})`,
    },
    {
      id: "type",
      header: "Type",
      cell: (r) => {
        const m = CODE_REQUEST_META[r.type];
        return (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg ring-1", m.tint)}><m.icon className="h-3.5 w-3.5" /></span>
            <span className="font-medium">{m.label}</span>
          </span>
        );
      },
      csv: (r) => CODE_REQUEST_META[r.type].label,
    },
    {
      id: "details",
      header: "What they asked for",
      cell: (r) => {
        const facts = requestFacts(r);
        return (
          <div className="max-w-[340px] space-y-1">
            {(r.preferredCode || facts.length > 0) && (
              <div className="flex flex-wrap gap-1">
                {r.preferredCode && <span className="rounded-md bg-primary/8 px-1.5 py-0.5 font-heading text-[11.5px] font-bold tracking-wider text-primary">{r.preferredCode}</span>}
                {facts.map((f) => <span key={f} className="rounded-md bg-muted px-1.5 py-0.5 text-[11.5px] text-foreground/80">{f}</span>)}
              </div>
            )}
            <p className="line-clamp-2 text-[12.5px] text-muted-foreground" title={r.message}>{r.message}</p>
          </div>
        );
      },
      csv: (r) => [r.preferredCode, ...requestFacts(r), r.message].filter(Boolean).join(" | "),
    },
    { id: "date", header: "Requested", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span>, csv: (r) => formatDate(r.createdAt) },
    {
      id: "status",
      header: "Status",
      cell: (r) => (
        <div className="space-y-1">
          <PartnerStatus status={r.status} />
          {r.status === "approved" && r.code && <p className="font-heading text-[12px] font-bold tracking-wider">{r.code}</p>}
          {r.status === "rejected" && r.adminNote && <p className="line-clamp-2 max-w-[220px] text-[11.5px] text-muted-foreground" title={r.adminNote}>{r.adminNote}</p>}
          {r.reviewedByName && <p className="text-[11px] text-muted-foreground">by {r.reviewedByName}</p>}
        </div>
      ),
      csv: (r) => `${r.status}${r.code ? ` ${r.code}` : ""}${r.adminNote ? ` (${r.adminNote})` : ""}`,
    },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (r) =>
        r.status === "pending" ? (
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="outline" className="rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setReject(r)} aria-label={`Reject ${r.requestNo}`}>
              <X /> <span className="max-xl:sr-only">Reject</span>
            </Button>
            <Button size="sm" className="rounded-lg" onClick={() => setApprove(r)} disabled={r.influencerId?.status !== "active"} title={r.influencerId?.status !== "active" ? "This partner is inactive" : undefined}>
              <Check /> Review & approve
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div>
      <AdminPageHeader title="Code Requests" description="Partners can ask for extra promo codes from their portal. Approving creates the code with the terms you choose." icon={TicketPlus} />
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
              { value: "pending", label: "Pending", count: t.pending ?? 0 },
              { value: "approved", label: "Approved", count: t.approved ?? 0 },
              { value: "rejected", label: "Rejected", count: t.rejected ?? 0 },
              { value: "cancelled", label: "Cancelled", count: t.cancelled ?? 0 },
              { value: "all", label: "All" },
            ]}
          />
          <ExportButton onClick={() => exportCsv(list.rows, columns, "code-requests.csv")} disabled={!list.rows.length} />
        </Toolbar>
        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : (
          <DataTable
            columns={columns}
            rows={list.rows}
            rowKey={(r) => r._id}
            loading={list.firstLoad}
            minWidth={980}
            empty={
              <EmptyBlock
                icon={TicketPlus}
                title={status === "pending" ? "No requests waiting" : "No requests here"}
                description="Partners request platform, event, seasonal, group or custom codes from the Promo codes page of their portal."
              />
            }
          />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
      <ApproveCodeRequestDialog request={approve} onClose={() => setApprove(null)} onDone={list.reload} />
      <RejectCodeRequestDialog request={reject} onClose={() => setReject(null)} onDone={list.reload} />
    </div>
  );
}
