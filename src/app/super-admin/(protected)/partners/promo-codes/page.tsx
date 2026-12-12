"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Ban, CalendarClock, CalendarX2, CircleCheck, Copy, Layers, Link2, MoreHorizontal, Pencil, Plus, TicketPercent, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { formatDate, saRequest } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, Meter, PRIMARY_CTA } from "@/components/super-admin/ui";
import { ColumnsMenu, DataTable, ExportButton, exportCsv, useColumnVisibility, type Column } from "@/components/super-admin/DataTable";
import { amountLabel, FilterTabs, PaginationBar, PartnerStatus, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { DuplicateCodeDialog, PromoCodeDialog, RenewCodeDialog, type PromoCodeRecord, type PromoDialogState } from "@/components/partners/admin/PromoCodeDialogs";

type StatusFilter = "all" | "active" | "expired" | "disabled";
type Confirm = { code: PromoCodeRecord; action: "disable" | "expire" | "delete" } | null;

const referralUrl = (code: string) => `${window.location.origin}/register?ref=${encodeURIComponent(code)}`;

// Super Admin > Partner Management > Promo Codes
export default function PromoCodesPage() {
  return (
    <Suspense fallback={null}>
      <PromoCodesView />
    </Suspense>
  );
}

function PromoCodesView() {
  const params = useSearchParams();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const influencerFilter = params.get("influencerId") ?? undefined;
  const list = usePagedList<PromoCodeRecord>("/superadmin/partners/promo-codes", { status: status === "all" ? undefined : status, search, page, influencerId: influencerFilter });

  const [dialog, setDialog] = useState<PromoDialogState>(null);
  const [renewTarget, setRenewTarget] = useState<PromoCodeRecord | null>(null);
  const [dupTarget, setDupTarget] = useState<PromoCodeRecord | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);

  const patch = async (code: PromoCodeRecord, action: "enable" | "disable" | "expire") => {
    try {
      const json = await saRequest(`/superadmin/partners/promo-codes/${code._id}`, { method: "PATCH", body: { action } });
      toast.success(json.message);
      list.reload();
    } catch (err) {
      toast.error("Couldn't update", { description: err instanceof Error ? err.message : undefined });
    }
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.action === "delete") {
        const json = await saRequest(`/superadmin/partners/promo-codes/${confirm.code._id}`, { method: "DELETE" });
        toast.success(json.message);
        list.reload();
      } else {
        await patch(confirm.code, confirm.action);
      }
      setConfirm(null);
    } catch (err) {
      toast.error("Couldn't delete", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async (code: string) => {
    try {
      await navigator.clipboard.writeText(referralUrl(code));
      toast.success("Referral link copied");
    } catch {
      toast.error("Couldn't copy", { description: referralUrl(code) });
    }
  };

  const columns: Column<PromoCodeRecord>[] = [
    { id: "code", header: "Promo code", pinned: true, cell: (r) => <span className="font-heading font-bold tracking-wide text-foreground">{r.code}</span>, csv: (r) => r.code },
    { id: "partner", header: "Partner", cell: (r) => r.influencer?.name ?? <span className="text-muted-foreground">General</span>, csv: (r) => r.influencer?.name ?? "" },
    { id: "campaign", header: "Campaign", cell: (r) => r.campaign?.name ?? <span className="text-muted-foreground">—</span>, csv: (r) => r.campaign?.name ?? "" },
    { id: "discount", header: "Discount", cell: (r) => amountLabel(r.discountType, r.discountValue), csv: (r) => amountLabel(r.discountType, r.discountValue) },
    {
      id: "commission",
      header: "Commission",
      cell: (r) => (
        <span>
          <span className="font-semibold">{amountLabel(r.commissionType, r.commissionValue)}</span>
          <span className="block text-[11.5px] text-muted-foreground">{r.commissionPlan === "lifetime" ? `Lifetime${r.renewalCommissionValue != null ? ` · renewals ${amountLabel(r.commissionType, r.renewalCommissionValue)}` : ""}` : "First payment"}</span>
        </span>
      ),
      csv: (r) => `${amountLabel(r.commissionType, r.commissionValue)} (${r.commissionPlan})`,
    },
    {
      id: "usage",
      header: "Usage",
      cell: (r) => (
        <div className="w-28">
          <p className="text-[12.5px] tabular-nums"><b>{r.usedCount}</b> / {r.usageLimit ?? "∞"}</p>
          {r.usageLimit != null && <Meter value={r.usedCount} max={r.usageLimit} className="mt-1" />}
        </div>
      ),
      csv: (r) => `${r.usedCount}/${r.usageLimit ?? "unlimited"}`,
    },
    { id: "expiry", header: "Expiry", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{r.expiresAt ? formatDate(r.expiresAt) : "Never"}</span>, csv: (r) => (r.expiresAt ? formatDate(r.expiresAt) : "Never") },
    { id: "status", header: "Status", cell: (r) => <PartnerStatus status={r.effectiveStatus} />, csv: (r) => r.effectiveStatus },
    { id: "createdBy", header: "Created by", cell: (r) => r.createdByName || "—", csv: (r) => r.createdByName, defaultHidden: true },
    { id: "created", header: "Created", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span>, csv: (r) => formatDate(r.createdAt), defaultHidden: true },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (r) => (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Actions for ${r.code}`} />}>
            <MoreHorizontal className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 rounded-xl">
            <DropdownMenuItem onClick={() => copyLink(r.code)}><Link2 /> Copy referral link</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setDialog({ mode: "edit", code: r })}><Pencil /> Edit</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setDupTarget(r)}><Copy /> Duplicate</DropdownMenuItem>
            <DropdownMenuSeparator />
            {r.status === "disabled" ? (
              <DropdownMenuItem onClick={() => patch(r, "enable")}><CircleCheck /> Enable</DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => setConfirm({ code: r, action: "disable" })}><Ban /> Disable</DropdownMenuItem>
            )}
            {r.effectiveStatus !== "expired" && <DropdownMenuItem onClick={() => setConfirm({ code: r, action: "expire" })}><CalendarX2 /> Expire now</DropdownMenuItem>}
            <DropdownMenuItem onClick={() => setRenewTarget(r)}><CalendarClock /> Renew</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" disabled={r.usedCount > 0} onClick={() => setConfirm({ code: r, action: "delete" })}><Trash2 /> Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];
  const { visible, hidden, toggle } = useColumnVisibility(columns);

  const confirmCopy = confirm && {
    disable: { title: `Disable ${confirm.code.code}?`, description: "New clicks and schools stop counting immediately. Schools already referred keep earning per their terms. You can enable it again.", label: "Disable" },
    expire: { title: `Expire ${confirm.code.code} now?`, description: "The code stops working for new referrals today. Use Renew to bring it back.", label: "Expire now" },
    delete: { title: `Delete ${confirm.code.code}?`, description: "This permanently removes the code. Only codes that never brought in a school can be deleted.", label: "Delete" },
  }[confirm.action];

  return (
    <div>
      <AdminPageHeader
        title="Promo Codes"
        description="Codes power referral links and give schools a discount. Only Super Admins can create or change them."
        icon={TicketPercent}
        actions={
          <>
            <Button variant="outline" className="rounded-xl" onClick={() => setDialog({ mode: "bulk" })}><Layers /> Bulk create</Button>
            <Button className={PRIMARY_CTA} onClick={() => setDialog({ mode: "create" })}><Plus /> Generate code</Button>
          </>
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
            }}
            options={[
              { value: "all", label: "All" },
              { value: "active", label: "Active" },
              { value: "expired", label: "Expired" },
              { value: "disabled", label: "Disabled" },
            ]}
          />
          <div className="flex gap-2">
            <SearchBox
              placeholder="Search code…"
              onSearch={(q) => {
                setSearch(q);
                setPage(1);
              }}
            />
            <ColumnsMenu columns={columns} hidden={hidden} onToggle={toggle} />
            <ExportButton onClick={() => exportCsv(list.rows, visible, "promo-codes.csv")} disabled={!list.rows.length} />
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
            empty={
              <EmptyBlock
                icon={TicketPercent}
                title={search || status !== "all" ? "No matching codes" : "No promo codes yet"}
                description="Approving a partner creates their first code. You can also generate codes here."
                action={<Button className={PRIMARY_CTA} onClick={() => setDialog({ mode: "create" })}><Plus /> Generate code</Button>}
              />
            }
          />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>

      <PromoCodeDialog state={dialog} onClose={() => setDialog(null)} onSaved={list.reload} />
      <RenewCodeDialog code={renewTarget} onClose={() => setRenewTarget(null)} onSaved={list.reload} />
      <DuplicateCodeDialog code={dupTarget} onClose={() => setDupTarget(null)} onSaved={list.reload} />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirmCopy?.title ?? ""}
        description={confirmCopy?.description}
        confirmLabel={confirmCopy?.label}
        loading={busy}
        onConfirm={runConfirm}
      />
    </div>
  );
}
