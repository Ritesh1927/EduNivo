"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Trash2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { saRequest } from "@/lib/superAdminApi";
import { formatDate, formatINR } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock } from "@/components/super-admin/ui";
import { ColumnsMenu, DataTable, ExportButton, exportCsv, useColumnVisibility, type Column } from "@/components/super-admin/DataTable";
import { compactNumber, FilterTabs, initials, PaginationBar, PartnerStatus, PLATFORM_LABELS, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";

interface Row {
  _id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  primaryPlatform: string;
  followers: number;
  status: string;
  lastLoginAt: string | null;
  createdAt: string;
  codes: string[];
  totals?: { clicks: number; schools: number; revenue: number; commission: number; available: number };
}

// Super Admin > Partner Management > Influencers
export default function InfluencersPage() {
  return (
    <Suspense fallback={null}>
      <InfluencersView />
    </Suspense>
  );
}

function InfluencersView() {
  const params = useSearchParams();
  const initial = params.get("status");
  const [status, setStatus] = useState<"all" | "active" | "inactive">(initial === "active" || initial === "inactive" ? initial : "all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<Row>("/superadmin/partners/influencers", { status: status === "all" ? undefined : status, search, page });
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const json = await saRequest(`/superadmin/partners/influencers/${deleteTarget._id}`, { method: "DELETE" });
      toast.success(json.message);
      setDeleteTarget(null);
      list.reload();
    } catch (err) {
      toast.error("Couldn't delete the partner", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<Row>[] = [
    {
      id: "name",
      header: "Partner",
      pinned: true,
      cell: (r) => (
        <Link href={`/super-admin/partners/influencers/${r._id}`} className="group flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-[12px] font-bold text-primary">{initials(r.name)}</span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-foreground group-hover:text-primary">{r.name}</span>
            <span className="block truncate text-[12px] text-muted-foreground">{r.email}</span>
          </span>
        </Link>
      ),
      csv: (r) => r.name,
    },
    { id: "email", header: "Email", cell: (r) => r.email, csv: (r) => r.email, defaultHidden: true },
    { id: "platform", header: "Platform", cell: (r) => <span>{PLATFORM_LABELS[r.primaryPlatform]}<span className="block text-[11.5px] text-muted-foreground">{compactNumber(r.followers)} followers</span></span>, csv: (r) => PLATFORM_LABELS[r.primaryPlatform] },
    { id: "codes", header: "Codes", cell: (r) => <span className="font-semibold tracking-wide">{r.codes.slice(0, 2).join(", ")}{r.codes.length > 2 ? ` +${r.codes.length - 2}` : ""}</span>, csv: (r) => r.codes.join(" ") },
    { id: "clicks", header: "Clicks", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => (r.totals?.clicks ?? 0).toLocaleString("en-IN"), csv: (r) => r.totals?.clicks ?? 0 },
    { id: "schools", header: "Schools", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => r.totals?.schools ?? 0, csv: (r) => r.totals?.schools ?? 0 },
    { id: "revenue", header: "Revenue", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => formatINR(r.totals?.revenue ?? 0), csv: (r) => r.totals?.revenue ?? 0 },
    { id: "commission", header: "Commission", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => formatINR(r.totals?.commission ?? 0), csv: (r) => r.totals?.commission ?? 0 },
    { id: "wallet", header: "Wallet", className: "text-right tabular-nums", headerClassName: "text-right", cell: (r) => formatINR(r.totals?.available ?? 0), csv: (r) => r.totals?.available ?? 0, defaultHidden: true },
    { id: "status", header: "Status", cell: (r) => <PartnerStatus status={r.status} />, csv: (r) => r.status },
    { id: "joined", header: "Joined", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span>, csv: (r) => formatDate(r.createdAt) },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "w-12 text-right",
      // Only inactive partners can be deleted (deactivate first).
      cell: (r) =>
        r.status === "inactive" ? (
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setDeleteTarget(r)} aria-label={`Delete ${r.name}`} title="Delete partner">
            <Trash2 className="h-4 w-4" />
          </Button>
        ) : null,
    },
  ];
  const { visible, hidden, toggle } = useColumnVisibility(columns);

  return (
    <div>
      <AdminPageHeader title="Influencers" description="Approved partners. Open one to see their schools, codes and earnings." icon={UsersRound} />
      <AdminPanel bodyClassName="p-0">
        <Toolbar>
          <FilterTabs
            label="Filter by status"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[{ value: "all", label: "All" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]}
          />
          <div className="flex gap-2">
            <SearchBox
              placeholder="Search name, email, city…"
              onSearch={(q) => {
                setSearch(q);
                setPage(1);
              }}
            />
            <ColumnsMenu columns={columns} hidden={hidden} onToggle={toggle} />
            <ExportButton onClick={() => exportCsv(list.rows, visible, "partners.csv")} disabled={!list.rows.length} />
          </div>
        </Toolbar>
        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : (
          <DataTable
            columns={visible}
            rows={list.rows}
            rowKey={(r) => r._id}
            loading={list.firstLoad}
            minWidth={980}
            empty={<EmptyBlock icon={UsersRound} title={search ? "No matching partners" : "No partners yet"} description="Approve an application to create a partner account." />}
          />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name ?? "partner"} permanently?`}
        description={"Their login, wallet, transaction history, notifications and unused promo codes are removed permanently. Used promo codes are disabled, and commission and payout records are kept for your accounts. This can't be undone."}
        confirmLabel="Delete partner"
        loading={deleting}
        onConfirm={remove}
      />
    </div>
  );
}
