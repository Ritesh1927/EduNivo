"use client";

import { useState } from "react";
import { Inbox } from "lucide-react";
import { formatDate } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, PartnerStatus, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";

interface Row {
  _id: string;
  schoolName: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  students: string;
  code: string;
  influencerId: { name: string } | null;
  status: string;
  createdAt: string;
}

// Super Admin > Partner Management > School Registrations (from Dashboard)
export default function RegistrationsPage() {
  const [status, setStatus] = useState<"all" | "new" | "converted">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<Row>("/superadmin/partners/registrations", { status: status === "all" ? undefined : status, search, page });

  const columns: Column<Row>[] = [
    { id: "school", header: "School", pinned: true, cell: (r) => <span className="font-semibold">{r.schoolName}<span className="block text-[12px] font-normal text-muted-foreground">{r.city} · {r.students} students</span></span>, csv: (r) => r.schoolName },
    { id: "contact", header: "Contact", cell: (r) => <span>{r.contactName}<span className="block text-[12px] text-muted-foreground">{r.email} · {r.phone}</span></span>, csv: (r) => `${r.contactName} ${r.email} ${r.phone}` },
    { id: "ref", header: "Referred by", cell: (r) => (r.code ? <span><b className="tracking-wide">{r.code}</b><span className="block text-[12px] text-muted-foreground">{r.influencerId?.name ?? "General code"}</span></span> : <span className="text-muted-foreground">Direct</span>), csv: (r) => r.code },
    { id: "date", header: "Received", cell: (r) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt)}</span>, csv: (r) => formatDate(r.createdAt) },
    { id: "status", header: "Status", cell: (r) => <PartnerStatus status={r.status} />, csv: (r) => r.status },
  ];

  return (
    <div>
      <AdminPageHeader
        title="School Registrations"
        description="Sign-up requests from the public Register page. Register the school with the same admin email and the referring partner is credited automatically."
        icon={Inbox}
      />
      <AdminPanel bodyClassName="p-0">
        <Toolbar>
          <FilterTabs label="Filter by status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "new", label: "New" }, { value: "converted", label: "Converted" }]} />
          <div className="flex gap-2">
            <SearchBox placeholder="Search school, email, code…" onSearch={(q) => { setSearch(q); setPage(1); }} />
            <ExportButton onClick={() => exportCsv(list.rows, columns, "school-registrations.csv")} disabled={!list.rows.length} />
          </div>
        </Toolbar>
        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : (
          <DataTable columns={columns} rows={list.rows} rowKey={(r) => r._id} loading={list.firstLoad} minWidth={820} empty={<EmptyBlock icon={Inbox} title="No registrations yet" />} />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>
    </div>
  );
}
