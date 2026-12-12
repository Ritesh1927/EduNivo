"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Ban, Check, ClipboardList, Eye, MessageSquareMore, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDate } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock } from "@/components/super-admin/ui";
import { DataTable, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, initials, PaginationBar, PartnerStatus, PLATFORM_LABELS, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { ApplicationSheet, ApproveDialog, ReviewMessageDialog, type ApplicationAction } from "@/components/partners/admin/ApplicationDialogs";

interface Row {
  _id: string;
  applicationNo: string;
  fullName: string;
  email: string;
  city: string;
  state: string;
  primaryPlatform: string;
  followers: number;
  averageViews: number;
  status: string;
  createdAt: string;
}

type StatusFilter = "all" | "pending" | "info_requested" | "approved" | "rejected";

// Super Admin > Partner Management > Applications
export default function ApplicationsPage() {
  return (
    <Suspense fallback={null}>
      <ApplicationsView />
    </Suspense>
  );
}

function ApplicationsView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const initialStatus = params.get("status") as StatusFilter | null;
  const [status, setStatus] = useState<StatusFilter>(initialStatus && ["pending", "info_requested", "approved", "rejected"].includes(initialStatus) ? initialStatus : "all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<Row, { counts: Record<string, number> }>("/superadmin/partners/applications", { status: status === "all" ? undefined : status, search, page });

  const openId = params.get("open");
  const setOpen = (id: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set("open", id);
    else next.delete("open");
    router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false });
  };

  const [approveTarget, setApproveTarget] = useState<{ _id: string; fullName: string; email?: string } | null>(null);
  const [messageTarget, setMessageTarget] = useState<{ app: { _id: string; fullName: string }; action: "reject" | "request_info" } | null>(null);

  const act = (action: ApplicationAction, app: { _id: string; fullName: string; email?: string }) => {
    if (action === "approve") setApproveTarget(app);
    else setMessageTarget({ app, action });
  };

  const counts = list.extra.counts ?? {};
  const total = Object.values(counts).reduce((s, n) => s + n, 0);
  const decidable = (s: string) => s === "pending" || s === "info_requested";

  const columns: Column<Row>[] = [
    {
      id: "name",
      header: "Name",
      pinned: true,
      cell: (r) => (
        <button type="button" onClick={() => setOpen(r._id)} className="flex min-w-0 items-center gap-3 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-[12px] font-bold text-primary">{initials(r.fullName)}</span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-foreground hover:text-primary">{r.fullName}</span>
            <span className="block truncate text-[12px] text-muted-foreground">{r.email}</span>
          </span>
        </button>
      ),
    },
    { id: "platform", header: "Platform", cell: (r) => <span className="font-medium">{PLATFORM_LABELS[r.primaryPlatform] ?? r.primaryPlatform}</span> },
    { id: "followers", header: "Followers", cell: (r) => <span className="tabular-nums">{r.followers.toLocaleString("en-IN")}</span>, className: "text-right", headerClassName: "text-right" },
    { id: "location", header: "Location", cell: (r) => <span className="text-muted-foreground">{[r.city, r.state].filter(Boolean).join(", ")}</span>, defaultHidden: true },
    { id: "applied", header: "Applied", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span> },
    { id: "status", header: "Status", cell: (r) => <PartnerStatus status={r.status} /> },
    {
      id: "actions",
      header: "Actions",
      pinned: true,
      headerClassName: "text-right",
      className: "text-right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setOpen(r._id)}><Eye /> View</Button>
          {decidable(r.status) && (
            <>
              <Button size="sm" className="rounded-lg max-md:hidden" onClick={() => act("approve", r)}><Check /> Approve</Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`More actions for ${r.fullName}`} />}>
                  <MoreHorizontal className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52 rounded-xl">
                  <DropdownMenuItem className="md:hidden" onClick={() => act("approve", r)}><Check /> Approve</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => act("request_info", r)}><MessageSquareMore /> Request more info</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => act("reject", r)}><Ban /> Reject</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader title="Applications" description="Creators who applied to become EduNivo partners." icon={ClipboardList} />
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
              { value: "all", label: "All", count: total },
              { value: "pending", label: "Pending", count: counts.pending ?? 0 },
              { value: "info_requested", label: "Info requested", count: counts.info_requested ?? 0 },
              { value: "approved", label: "Approved", count: counts.approved ?? 0 },
              { value: "rejected", label: "Rejected", count: counts.rejected ?? 0 },
            ]}
          />
          <SearchBox
            placeholder="Search name, email, city…"
            onSearch={(q) => {
              setSearch(q);
              setPage(1);
            }}
          />
        </Toolbar>
        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : (
          <DataTable
            columns={columns}
            rows={list.rows}
            rowKey={(r) => r._id}
            loading={list.firstLoad}
            minWidth={820}
            empty={<EmptyBlock icon={ClipboardList} title={search ? "No matching applications" : "No applications here yet"} description="Share the Become a Partner page with creators to start receiving applications." />}
          />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>

      <ApplicationSheet id={openId} onClose={() => setOpen(null)} onAction={(a, app) => act(a, app)} />
      <ApproveDialog
        app={approveTarget}
        onClose={() => setApproveTarget(null)}
        onDone={() => {
          list.reload();
          setOpen(null);
        }}
      />
      <ReviewMessageDialog
        target={messageTarget}
        onClose={() => setMessageTarget(null)}
        onDone={() => {
          list.reload();
          setOpen(null);
        }}
      />
    </div>
  );
}
