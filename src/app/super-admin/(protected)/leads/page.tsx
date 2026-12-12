"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CalendarClock, CalendarDays, Check, Eye, Loader2, Mail, MessageCircle, MessageSquareText, Newspaper, Phone, PresentationIcon, RefreshCw, Save, Sparkles,
  Trash2, TrendingUp, X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { timeAgo } from "@/lib/bugReports/client";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, KpiCard, StatusPill, type StatusTone } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, SearchBox, Toolbar, usePagedList } from "@/components/partners/admin/kit";
import { LEADS_CHANGED_EVENT } from "@/components/super-admin/events";

type Kind = "demo" | "contact" | "newsletter";
type Status = "new" | "contacted" | "demo_scheduled" | "converted" | "closed";

interface LeadRow {
  _id: string;
  kind: Kind;
  schoolName: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  students: string;
  message: string;
  ipAddress: string;
  userAgent: string;
  status: Status;
  notes: string;
  handledByName?: string;
  statusUpdatedAt?: string | null;
  createdAt: string;
}

interface Counts {
  total: Partial<Record<Kind, number>>;
  new: Partial<Record<Kind, number>>;
  demoToday: number;
  demoWeek: number;
  demoConverted: number;
}

const STATUS: Record<Status, { label: string; tone: StatusTone }> = {
  new: { label: "New", tone: "warning" },
  contacted: { label: "Contacted", tone: "info" },
  demo_scheduled: { label: "Demo scheduled", tone: "progress" },
  converted: { label: "Converted", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
};
const STATUS_ORDER = Object.keys(STATUS) as Status[];

const KIND_META: Record<Kind, { label: string; icon: typeof PresentationIcon }> = {
  demo: { label: "Demo requests", icon: PresentationIcon },
  contact: { label: "Contact messages", icon: MessageSquareText },
  newsletter: { label: "Newsletter", icon: Newspaper },
};

// Dates and times are always shown in IST, where the team works.
const IST = "Asia/Kolkata";
const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST });
const fmtTime = (d: string) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: IST });
const fmtDay = (d: string) => new Date(d).toLocaleDateString("en-IN", { weekday: "long", timeZone: IST });

/** "Chrome on Android (mobile)" from a user agent. */
function deviceOf(ua: string): string {
  if (!ua) return "Unknown";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  const mobile = /Mobile|Android|iPhone/.test(ua);
  return `${browser}${os ? ` on ${os}` : ""}${mobile ? " (mobile)" : ""}`;
}

const waLink = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
};

function Received({ at }: { at: string }) {
  return (
    <div className="whitespace-nowrap">
      <p className="font-semibold text-foreground">{fmtDate(at)}</p>
      <p className="text-[12px] text-muted-foreground">{fmtTime(at)} · {timeAgo(at)}</p>
    </div>
  );
}

// Super Admin > Website > Demo Requests
export default function LeadsPage() {
  return (
    <Suspense fallback={null}>
      <LeadsView />
    </Suspense>
  );
}

function LeadsView() {
  const params = useSearchParams();
  const initialKind = params.get("kind") as Kind | null;
  const [kind, setKind] = useState<Kind>(initialKind && initialKind in KIND_META ? initialKind : "demo");
  const [status, setStatus] = useState<Status | "all">("all");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<LeadRow, { counts: Counts }>("/superadmin/leads", { kind, status: status === "all" ? undefined : status, q: q || undefined, from: from || undefined, to: to || undefined, page });
  const [open, setOpen] = useState<LeadRow | null>(null);
  const c = list.extra.counts;
  const reset = () => setPage(1);

  const refresh = () => {
    list.reload();
    window.dispatchEvent(new Event(LEADS_CHANGED_EVENT));
  };

  const receivedCol: Column<LeadRow> = { id: "received", header: "Received", pinned: true, cell: (r) => <Received at={r.createdAt} />, csv: (r) => fmtDate(r.createdAt) };
  const timeCsv: Column<LeadRow> = { id: "time", header: "Time (IST)", cell: () => null, csv: (r) => fmtTime(r.createdAt), defaultHidden: true };
  const statusCol: Column<LeadRow> = { id: "status", header: "Status", cell: (r) => <StatusPill tone={STATUS[r.status].tone} label={STATUS[r.status].label} />, csv: (r) => STATUS[r.status].label };
  const viewCol: Column<LeadRow> = {
    id: "view",
    header: "",
    pinned: true,
    className: "text-right",
    cell: (r) => (
      <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setOpen(r)} aria-label={`View enquiry from ${r.schoolName || r.contactPerson || r.email}`}>
        <Eye /> View
      </Button>
    ),
  };
  const emailCell = (r: LeadRow) => <a href={`mailto:${r.email}`} className="hover:text-primary hover:underline">{r.email}</a>;

  const columns: Column<LeadRow>[] =
    kind === "demo"
      ? [
          receivedCol,
          timeCsv,
          {
            id: "school",
            header: "School",
            cell: (r) => (
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{r.schoolName}</p>
                <p className="text-[12px] text-muted-foreground">{r.city}</p>
              </div>
            ),
            csv: (r) => r.schoolName,
          },
          { id: "city", header: "City", cell: (r) => r.city, csv: (r) => r.city, defaultHidden: true },
          { id: "person", header: "Contact person", cell: (r) => <span className="font-medium">{r.contactPerson}</span>, csv: (r) => r.contactPerson },
          { id: "phone", header: "Mobile", cell: (r) => <a href={`tel:${r.phone}`} className="whitespace-nowrap tabular-nums hover:text-primary hover:underline">{r.phone}</a>, csv: (r) => r.phone },
          { id: "email", header: "Email", cell: emailCell, csv: (r) => r.email },
          { id: "students", header: "Students", cell: (r) => <span className="whitespace-nowrap">{r.students}</span>, csv: (r) => r.students },
          statusCol,
          { id: "notes", header: "Notes", cell: (r) => <span className="line-clamp-2 max-w-[200px] text-[12px] text-muted-foreground">{r.notes || "—"}</span>, csv: (r) => r.notes, defaultHidden: true },
          viewCol,
        ]
      : kind === "contact"
        ? [
            receivedCol,
            timeCsv,
            { id: "name", header: "Name", cell: (r) => <span className="font-semibold">{r.contactPerson}</span>, csv: (r) => r.contactPerson },
            { id: "email", header: "Email", cell: emailCell, csv: (r) => r.email },
            { id: "phone", header: "Phone", cell: (r) => (r.phone ? <a href={`tel:${r.phone}`} className="hover:text-primary hover:underline">{r.phone}</a> : "—"), csv: (r) => r.phone },
            { id: "message", header: "Message", cell: (r) => <span className="line-clamp-2 max-w-[360px] text-muted-foreground" title={r.message}>{r.message}</span>, csv: (r) => r.message },
            statusCol,
            viewCol,
          ]
        : [receivedCol, timeCsv, { id: "email", header: "Email", cell: emailCell, csv: (r) => r.email }, viewCol];

  return (
    <div>
      <AdminPageHeader
        title="Demo Requests"
        description="Everything visitors submit on the website: demo requests, contact messages and newsletter sign-ups, with the date and time received (IST)."
        icon={PresentationIcon}
        actions={
          <Button variant="outline" className="rounded-xl" onClick={refresh}>
            <RefreshCw /> Refresh
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard loading={!c} label="New demo requests" value={c?.new.demo ?? 0} icon={Sparkles} tone="warning" hint="Not followed up yet" />
        <KpiCard loading={!c} label="Received today" value={c?.demoToday ?? 0} icon={CalendarClock} tone="info" hint="Demo requests since midnight" />
        <KpiCard loading={!c} label="Last 7 days" value={c?.demoWeek ?? 0} icon={CalendarDays} tone="primary" hint={`${c?.total.demo ?? 0} demo requests in total`} />
        <KpiCard loading={!c} label="Converted" value={c?.demoConverted ?? 0} icon={TrendingUp} tone="success" hint="Became EduNivo schools" />
      </div>

      <AdminPanel bodyClassName="p-0">
        <Toolbar>
          <FilterTabs
            label="Enquiry type"
            value={kind}
            onChange={(v) => {
              setKind(v);
              setStatus("all");
              reset();
            }}
            options={(Object.keys(KIND_META) as Kind[]).map((k) => ({ value: k, label: KIND_META[k].label, count: c?.total[k] ?? 0 }))}
          />
          <ExportButton onClick={() => exportCsv(list.rows, columns, `${kind}-enquiries.csv`)} disabled={!list.rows.length} />
        </Toolbar>

        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-3 sm:px-5">
          <SearchBox
            placeholder={kind === "demo" ? "Search school, name, phone, email, city…" : "Search name, email, phone…"}
            onSearch={(v) => {
              setQ(v);
              reset();
            }}
            className="w-full sm:w-72"
          />
          {kind !== "newsletter" && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
              {(["all", ...STATUS_ORDER] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setStatus(s);
                    reset();
                  }}
                  aria-pressed={status === s}
                  className={cn(
                    "h-8 rounded-full px-3 text-[12px] font-semibold ring-1 transition-colors",
                    status === s ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-muted-foreground ring-border hover:text-foreground",
                  )}
                >
                  {s === "all" ? "All" : STATUS[s].label}
                  {s === "new" && !!c?.new[kind] && <span className={cn("ml-1.5 tabular-nums", status === s ? "opacity-80" : "text-warning")}>{c.new[kind]}</span>}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-1.5 sm:ml-auto">
            <label className="sr-only" htmlFor="ld-from">From date</label>
            <input id="ld-from" type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); reset(); }} className="h-8 rounded-lg bg-card px-2 text-[12px] ring-1 ring-border outline-none focus:ring-2 focus:ring-primary" />
            <span className="text-[12px] text-muted-foreground">to</span>
            <label className="sr-only" htmlFor="ld-to">To date</label>
            <input id="ld-to" type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); reset(); }} className="h-8 rounded-lg bg-card px-2 text-[12px] ring-1 ring-border outline-none focus:ring-2 focus:ring-primary" />
            {(from || to) && (
              <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2" onClick={() => { setFrom(""); setTo(""); reset(); }} aria-label="Clear dates"><X /></Button>
            )}
          </div>
        </div>

        {list.error && !list.rows.length ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : (
          <DataTable
            columns={columns.filter((col) => !col.defaultHidden)}
            rows={list.rows}
            rowKey={(r) => r._id}
            loading={list.firstLoad}
            minWidth={kind === "demo" ? 1080 : kind === "contact" ? 900 : 520}
            empty={
              <EmptyBlock
                icon={KIND_META[kind].icon}
                title={q || from || to || status !== "all" ? "Nothing matches these filters" : `No ${KIND_META[kind].label.toLowerCase()} yet`}
                description={kind === "demo" ? "Requests from the “Request a free demo” form on the website appear here the moment they're submitted." : "Submissions from the website appear here as they arrive."}
              />
            }
          />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>

      <LeadSheet
        lead={open}
        onClose={() => setOpen(null)}
        onChanged={(next) => {
          setOpen(next);
          refresh();
        }}
        onDeleted={() => {
          setOpen(null);
          refresh();
        }}
      />
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[11.5px] font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-[13.5px] font-semibold break-words text-foreground">{children || "—"}</dd>
    </div>
  );
}

function LeadSheet({ lead, onClose, onChanged, onDeleted }: { lead: LeadRow | null; onClose: () => void; onChanged: (l: LeadRow) => void; onDeleted: () => void }) {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [prevId, setPrevId] = useState<string | null>(null);
  if ((lead?._id ?? null) !== prevId) {
    setPrevId(lead?._id ?? null);
    setNotes(lead?.notes ?? "");
    setConfirmDelete(false);
  }

  const save = async (body: { status?: Status; notes?: string }, what: string) => {
    if (!lead) return;
    setBusy(what);
    try {
      const json = await saRequest<{ data: LeadRow }>(`/superadmin/leads/${lead._id}`, { method: "PATCH", body });
      toast.success(body.status ? `Marked as ${STATUS[body.status].label.toLowerCase()}` : "Notes saved");
      onChanged({ ...lead, ...json.data, status: json.data.status ?? "new" });
    } catch (err) {
      toast.error("Couldn't save", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!lead) return;
    setBusy("delete");
    try {
      await saRequest(`/superadmin/leads/${lead._id}`, { method: "DELETE" });
      toast.success("Enquiry deleted");
      onDeleted();
    } catch (err) {
      toast.error("Couldn't delete", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(null);
    }
  };

  const title = lead ? (lead.kind === "demo" ? lead.schoolName : lead.kind === "contact" ? lead.contactPerson : lead.email) : "";

  return (
    <Sheet open={!!lead} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {lead && (
          <>
            <div className="border-b border-border/60 px-6 pt-6 pb-4 pr-12">
              <p className="text-[11.5px] font-semibold tracking-wider text-primary uppercase">{KIND_META[lead.kind].label.replace(/s$/, "")}</p>
              <SheetTitle className="mt-1 font-heading text-[19px] font-bold">{title}</SheetTitle>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {lead.kind !== "newsletter" && <StatusPill tone={STATUS[lead.status].tone} label={STATUS[lead.status].label} />}
                <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                  <CalendarClock className="h-3.5 w-3.5" /> {fmtDay(lead.createdAt)}, {fmtDate(lead.createdAt)} at {fmtTime(lead.createdAt)} IST
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Quick actions */}
              <div className="flex flex-wrap gap-2">
                {lead.phone && (
                  <>
                    <Button size="sm" variant="outline" className="rounded-lg" nativeButton={false} render={<a href={`tel:${lead.phone}`} />}><Phone /> Call</Button>
                    <Button size="sm" className="rounded-lg bg-[#25D366] text-white hover:bg-[#1ebe5b]" nativeButton={false} render={<a href={waLink(lead.phone)} target="_blank" rel="noopener noreferrer" />}><MessageCircle /> WhatsApp</Button>
                  </>
                )}
                <Button size="sm" variant="outline" className="rounded-lg" nativeButton={false} render={<a href={`mailto:${lead.email}?subject=${encodeURIComponent(lead.kind === "demo" ? `Your EduNivo demo for ${lead.schoolName}` : "Re: your message to EduNivo")}`} />}>
                  <Mail /> Email
                </Button>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-2xl bg-muted/40 p-4 ring-1 ring-border/60">
                {lead.kind === "demo" && <Field label="School" className="col-span-2">{lead.schoolName}</Field>}
                {lead.kind !== "newsletter" && <Field label={lead.kind === "demo" ? "Contact person" : "Name"}>{lead.contactPerson}</Field>}
                {lead.kind !== "newsletter" && <Field label={lead.kind === "demo" ? "Mobile" : "Phone"}>{lead.phone}</Field>}
                <Field label="Email" className="col-span-2">{lead.email}</Field>
                {lead.kind === "demo" && <Field label="City">{lead.city}</Field>}
                {lead.kind === "demo" && <Field label="Students">{lead.students}</Field>}
                <Field label="Received on">{fmtDate(lead.createdAt)}</Field>
                <Field label="Time (IST)">{fmtTime(lead.createdAt)}</Field>
              </dl>

              {lead.kind === "contact" && lead.message && (
                <section>
                  <h3 className="mb-2 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Message</h3>
                  <p className="rounded-xl border-l-[3px] border-primary bg-muted/40 px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-line">{lead.message}</p>
                </section>
              )}

              {lead.kind !== "newsletter" && (
                <section>
                  <h3 className="mb-2 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Follow-up status</h3>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Set status">
                    {STATUS_ORDER.map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={!!busy}
                        onClick={() => s !== lead.status && save({ status: s }, s)}
                        aria-pressed={lead.status === s}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold ring-1 transition-colors disabled:opacity-60",
                          lead.status === s ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-foreground ring-border hover:ring-primary/40",
                        )}
                      >
                        {busy === s ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : lead.status === s && <Check className="h-3.5 w-3.5" />}
                        {STATUS[s].label}
                      </button>
                    ))}
                  </div>
                  {lead.statusUpdatedAt && lead.handledByName && (
                    <p className="mt-2 text-[12px] text-muted-foreground">Last updated by {lead.handledByName} · {timeAgo(lead.statusUpdatedAt)}</p>
                  )}
                </section>
              )}

              {lead.kind !== "newsletter" && (
                <section>
                  <h3 className="mb-2 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Internal notes</h3>
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={2000} placeholder="e.g. Called on Monday, demo fixed for Thursday 11 am." className="rounded-xl" aria-label="Internal notes" />
                  <div className="mt-2 flex justify-end">
                    <Button size="sm" className="rounded-lg" disabled={!!busy || notes === (lead.notes ?? "")} onClick={() => save({ notes }, "notes")}>
                      {busy === "notes" ? <Loader2 className="animate-spin" /> : <Save />} Save notes
                    </Button>
                  </div>
                </section>
              )}

              <section>
                <h3 className="mb-2 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Submitted from</h3>
                <dl className="grid grid-cols-2 gap-4">
                  <Field label="Device">{deviceOf(lead.userAgent)}</Field>
                  <Field label="IP address">{lead.ipAddress}</Field>
                </dl>
              </section>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border/60 px-6 py-3.5">
              {confirmDelete ? (
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[12.5px] text-muted-foreground">Delete this enquiry for good?</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" className="rounded-lg" onClick={() => setConfirmDelete(false)}>Keep</Button>
                    <Button size="sm" variant="destructive" className="rounded-lg" onClick={remove} disabled={busy === "delete"}>
                      {busy === "delete" ? <Loader2 className="animate-spin" /> : <Trash2 />} Delete
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <Button size="sm" variant="ghost" className="rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirmDelete(true)}>
                    <Trash2 /> Delete
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-lg" onClick={onClose}>Close</Button>
                </>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
