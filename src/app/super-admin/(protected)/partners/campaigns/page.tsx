"use client";

import { useState, type FormEvent } from "react";
import { Archive, ArchiveRestore, CalendarRange, Loader2, Megaphone, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { formatDate, formatINR, saRequest } from "@/lib/superAdminApi";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, PRIMARY_CTA, SURFACE } from "@/components/super-admin/ui";
import { cn } from "@/lib/utils";
import { campaignState, FilterTabs, PaginationBar, PartnerStatus, SearchBox, usePagedList } from "@/components/partners/admin/kit";
import { FormField, usePartnerOptions } from "@/components/partners/admin/forms";
import { MultiPicker, type PickOption } from "@/components/partners/admin/MultiPicker";

interface CampaignRow {
  _id: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  isArchived: boolean;
  createdByName: string;
  influencers: { _id: string; name: string }[];
  promoCodes: { _id: string; code: string }[];
  stats: { clicks: number; schools: number; paid: number; revenue: number; conversion: number };
}

type StateFilter = "all" | "running" | "upcoming" | "ended" | "archived";

// Super Admin > Partner Management > Campaigns
export default function CampaignsPage() {
  const [state, setState] = useState<StateFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<CampaignRow>("/superadmin/partners/campaigns", { state: state === "all" ? undefined : state, search, page, limit: 12 });
  const [editing, setEditing] = useState<CampaignRow | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CampaignRow | null>(null);
  const [busy, setBusy] = useState(false);

  const archive = async (c: CampaignRow, action: "archive" | "unarchive") => {
    try {
      const json = await saRequest(`/superadmin/partners/campaigns/${c._id}`, { method: "PATCH", body: { action } });
      toast.success(json.message);
      list.reload();
    } catch (err) {
      toast.error("Couldn't update", { description: err instanceof Error ? err.message : undefined });
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const json = await saRequest(`/superadmin/partners/campaigns/${deleteTarget._id}`, { method: "DELETE" });
      toast.success(json.message);
      setDeleteTarget(null);
      list.reload();
    } catch (err) {
      toast.error("Couldn't delete", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <AdminPageHeader
        title="Campaigns"
        description="Group promo codes and partners, and track how each campaign converts."
        icon={Megaphone}
        actions={<Button className={PRIMARY_CTA} onClick={() => setEditing("new")}><Plus /> New campaign</Button>}
      />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          label="Filter campaigns"
          value={state}
          onChange={(v) => {
            setState(v);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All" },
            { value: "running", label: "Running" },
            { value: "upcoming", label: "Upcoming" },
            { value: "ended", label: "Ended" },
            { value: "archived", label: "Archived" },
          ]}
        />
        <SearchBox
          placeholder="Search campaigns…"
          onSearch={(q) => {
            setSearch(q);
            setPage(1);
          }}
        />
      </div>

      {list.error && !list.rows.length ? (
        <AdminPanel><ErrorBlock message={list.error} onRetry={list.reload} /></AdminPanel>
      ) : list.firstLoad ? (
        <div className="grid gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>
      ) : list.rows.length === 0 ? (
        <AdminPanel>
          <EmptyBlock icon={Megaphone} title="No campaigns here" description="Create a campaign, then assign promo codes and partners to it." action={<Button className={PRIMARY_CTA} onClick={() => setEditing("new")}><Plus /> New campaign</Button>} />
        </AdminPanel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.rows.map((c) => (
            <article key={c._id} className={cn(SURFACE, "flex flex-col p-5")}>
              <header className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 font-heading text-[16px] font-bold">{c.name} <PartnerStatus status={campaignState(c)} /></h2>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted-foreground"><CalendarRange className="h-3.5 w-3.5" /> {formatDate(c.startDate)} – {formatDate(c.endDate)}</p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 rounded-lg" aria-label={`Actions for ${c.name}`} />}>
                    <MoreHorizontal className="h-4 w-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44 rounded-xl">
                    <DropdownMenuItem onClick={() => setEditing(c)}><Pencil /> Edit</DropdownMenuItem>
                    {c.isArchived ? (
                      <DropdownMenuItem onClick={() => archive(c, "unarchive")}><ArchiveRestore /> Restore</DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onClick={() => archive(c, "archive")}><Archive /> Archive</DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleteTarget(c)}><Trash2 /> Delete</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </header>
              {c.description && <p className="mt-3 line-clamp-2 text-[13px] text-muted-foreground">{c.description}</p>}
              <dl className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {[
                  { label: "Clicks", value: c.stats.clicks.toLocaleString("en-IN") },
                  { label: "Schools", value: c.stats.schools },
                  { label: "Paid", value: c.stats.paid },
                  { label: "Revenue", value: formatINR(c.stats.revenue) },
                  { label: "Conversion", value: `${c.stats.conversion}%` },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl bg-muted/50 px-2.5 py-2">
                    <dt className="text-[11px] text-muted-foreground">{s.label}</dt>
                    <dd className="truncate font-heading text-[15px] font-bold tabular-nums">{s.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 space-y-2 text-[12.5px]">
                <p className="text-muted-foreground">
                  <span className="font-semibold text-foreground">Partners:</span> {c.influencers.length ? c.influencers.map((i) => i.name).join(", ") : "none assigned"}
                </p>
                <p className="text-muted-foreground">
                  <span className="font-semibold text-foreground">Codes:</span> {c.promoCodes.length ? c.promoCodes.map((p) => p.code).join(", ") : "none assigned"}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
      {list.pagination && list.pagination.pages > 1 && (
        <div className={cn(SURFACE, "mt-4 overflow-hidden")}>
          <PaginationBar pagination={list.pagination} onPage={setPage} />
        </div>
      )}

      <CampaignDialog campaign={editing} onClose={() => setEditing(null)} onSaved={list.reload} />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name ?? ""}"?`}
        description="Only campaigns with no tracked clicks or schools can be deleted. Its promo codes stay, without a campaign."
        confirmLabel="Delete"
        loading={busy}
        onConfirm={remove}
      />
    </div>
  );
}

function CampaignDialog({ campaign, onClose, onSaved }: { campaign: CampaignRow | "new" | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", description: "", startDate: "", endDate: "" });
  const [partners, setPartners] = useState<PickOption[]>([]);
  const [codes, setCodes] = useState<PickOption[]>([]);
  const [codeSearch, setCodeSearch] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const partnerOptions = usePartnerOptions();
  const codeOptions = usePagedList<{ _id: string; code: string; influencer: { name: string } | null; campaign: { name: string } | null }>("/superadmin/partners/promo-codes", { search: codeSearch, limit: 50 });

  const [prev, setPrev] = useState<CampaignRow | "new" | null>(null);
  if (campaign !== prev) {
    setPrev(campaign);
    setErrors({});
    setCodeSearch("");
    if (campaign && campaign !== "new") {
      setForm({ name: campaign.name, description: campaign.description, startDate: campaign.startDate.slice(0, 10), endDate: campaign.endDate.slice(0, 10) });
      setPartners(campaign.influencers.map((i) => ({ id: i._id, label: i.name })));
      setCodes(campaign.promoCodes.map((p) => ({ id: p._id, label: p.code })));
    } else {
      setForm({ name: "", description: "", startDate: new Date().toISOString().slice(0, 10), endDate: "" });
      setPartners([]);
      setCodes([]);
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!campaign) return;
    const next: Record<string, string> = {};
    if (form.name.trim().length < 2) next.name = "Name the campaign.";
    if (!form.startDate) next.startDate = "Choose a start date.";
    if (!form.endDate) next.endDate = "Choose an end date.";
    else if (form.startDate && form.endDate < form.startDate) next.endDate = "Ends before it starts.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const data = {
      name: form.name,
      description: form.description,
      startDate: new Date(`${form.startDate}T00:00:00`).toISOString(),
      endDate: new Date(`${form.endDate}T23:59:59`).toISOString(),
      influencerIds: partners.map((p) => p.id),
      promoCodeIds: codes.map((c) => c.id),
    };
    setSaving(true);
    try {
      const json = campaign === "new"
        ? await saRequest("/superadmin/partners/campaigns", { method: "POST", body: data })
        : await saRequest(`/superadmin/partners/campaigns/${campaign._id}`, { method: "PATCH", body: { action: "edit", data } });
      toast.success(json.message);
      onSaved();
      onClose();
    } catch (err) {
      toast.error("Couldn't save the campaign", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!campaign} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Megaphone className="h-5 w-5" /></span>
          <div>
            <DialogTitle className="font-heading text-[17px] font-bold">{campaign === "new" ? "New campaign" : "Edit campaign"}</DialogTitle>
            <DialogDescription className="text-[12.5px]">Activity on assigned codes counts towards this campaign from now on.</DialogDescription>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Campaign name" error={errors.name} htmlFor="cp-name">
            <Input id="cp-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} maxLength={100} className="h-10 rounded-xl" placeholder="e.g. Back to School 2026" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Start date" error={errors.startDate} htmlFor="cp-start">
              <Input id="cp-start" type="date" value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} className="h-10 rounded-xl" />
            </FormField>
            <FormField label="End date" error={errors.endDate} htmlFor="cp-end">
              <Input id="cp-end" type="date" value={form.endDate} min={form.startDate || undefined} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} className="h-10 rounded-xl" />
            </FormField>
          </div>
          <FormField label="Description" htmlFor="cp-desc">
            <Textarea id="cp-desc" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows={3} maxLength={2000} className="rounded-xl" />
          </FormField>
          <FormField label={`Assign partners (${partners.length})`}>
            <MultiPicker
              options={(partnerOptions.data ?? []).map((p) => ({ id: p._id, label: p.name, hint: p.email }))}
              selected={partners}
              onChange={setPartners}
              placeholder="Search partners…"
              emptyText="No partners found."
              loading={partnerOptions.loading}
            />
          </FormField>
          <FormField label={`Assign promo codes (${codes.length})`} hint="A code belongs to one campaign; picking it here moves it from any other.">
            <MultiPicker
              options={codeOptions.rows.map((c) => ({ id: c._id, label: c.code, hint: [c.influencer?.name, c.campaign ? `in ${c.campaign.name}` : ""].filter(Boolean).join(" · ") }))}
              selected={codes}
              onChange={setCodes}
              onSearch={setCodeSearch}
              placeholder="Search codes…"
              emptyText="No codes found."
              loading={codeOptions.loading}
            />
          </FormField>
          <div className="flex justify-end gap-2 border-t border-border/60 pt-4">
            <Button type="button" variant="outline" className="rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" className={PRIMARY_CTA} disabled={saving}>{saving && <Loader2 className="animate-spin" />} {campaign === "new" ? "Create campaign" : "Save changes"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
