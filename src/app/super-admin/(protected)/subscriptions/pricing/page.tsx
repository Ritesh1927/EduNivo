"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BadgeIndianRupee, Loader2, Package, Pencil, Plus, Puzzle, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { formatMoney } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, PRIMARY_CTA } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, PaginationBar, SearchBox, Toolbar, usePagedList, useSaData } from "@/components/partners/admin/kit";
import { FormField, Segmented, fieldClass } from "@/components/partners/admin/forms";
import { FeatureIcon } from "@/components/subscriptions/shared/icons";
import { dateInput, fmtDate } from "@/components/subscriptions/shared/status";
import { SchoolPicker, type PickedSchool } from "@/components/subscriptions/admin/SchoolPicker";
import type { FeatureRecord, PackageRecord } from "@/components/subscriptions/shared/types";

type Kind = "package" | "feature";

interface PriceRow {
  _id: string;
  schoolId: string;
  school: { _id: string; schoolName: string; schoolCode: string } | null;
  packageId?: string;
  package?: { _id: string; name: string; monthlyPrice: number; yearlyPrice: number } | null;
  featureKey?: string;
  feature?: { key: string; name: string; icon: string; monthlyPrice: number; yearlyPrice: number; defaultPrice: number } | null;
  monthlyPrice: number;
  yearlyPrice: number;
  defaultPrice?: number;
  validUntil: string | null;
  notes: string;
  updatedByName: string;
  updatedAt: string;
}

const pct = (list: number, price: number) => (list > 0 && price < list ? Math.round(((list - price) / list) * 100) : 0);

function PricingInner() {
  const sp = useSearchParams();
  const preset = sp.get("school") ? { schoolId: sp.get("school")!, schoolName: sp.get("name") || "Selected school" } : null;
  const [kind, setKind] = useState<Kind>("package");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const list = usePagedList<PriceRow, { totals?: { package: number; feature: number } }>("/superadmin/subscriptions/pricing", { type: kind, q, page });
  const [editing, setEditing] = useState<{ row: PriceRow | null; kind: Kind } | null>(preset ? { row: null, kind: "package" } : null);
  const [deleting, setDeleting] = useState<PriceRow | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      const res = await saRequest(`/superadmin/subscriptions/pricing/${deleting._id}?type=${kind}`, { method: "DELETE" });
      toast.success(res.message);
      setDeleting(null);
      list.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    } finally {
      setBusy(false);
    }
  };

  const listOf = (r: PriceRow) => (kind === "package" ? r.package : r.feature);
  const columns: Column<PriceRow>[] = [
    {
      id: "school",
      header: "School",
      pinned: true,
      csv: (r) => r.school?.schoolName ?? "",
      cell: (r) => (
        <Link href={`/super-admin/subscriptions/schools/${r.schoolId}`} className="font-semibold hover:text-primary">
          {r.school?.schoolName ?? "Unknown school"}
          {r.school?.schoolCode && <span className="ml-1.5 font-mono text-[11.5px] font-normal text-muted-foreground">{r.school.schoolCode}</span>}
        </Link>
      ),
    },
    {
      id: "item",
      header: kind === "package" ? "Package" : "Add-on",
      csv: (r) => (kind === "package" ? r.package?.name : r.feature?.name) ?? "",
      cell: (r) => (
        <span className="inline-flex items-center gap-2 font-medium">
          {kind === "package" ? <Package className="h-4 w-4 text-primary" /> : <FeatureIcon name={r.feature?.icon ?? "Sparkles"} className="text-primary" />}
          {(kind === "package" ? r.package?.name : r.feature?.name) ?? r.featureKey}
        </span>
      ),
    },
    {
      id: "monthly",
      header: "Monthly",
      csv: (r) => r.monthlyPrice,
      cell: (r) => {
        const l = listOf(r);
        const d = pct(l?.monthlyPrice ?? 0, r.monthlyPrice);
        return (
          <div className="tabular-nums">
            <p className="font-semibold">{formatMoney(r.monthlyPrice)}</p>
            {l && <p className="text-[11.5px] text-muted-foreground">list {formatMoney(l.monthlyPrice)}{d ? <span className="ml-1 font-semibold text-success">−{d}%</span> : null}</p>}
          </div>
        );
      },
    },
    {
      id: "yearly",
      header: "Yearly",
      csv: (r) => r.yearlyPrice,
      cell: (r) => {
        const l = listOf(r);
        const d = pct(l?.yearlyPrice ?? 0, r.yearlyPrice);
        return (
          <div className="tabular-nums">
            <p className="font-semibold">{formatMoney(r.yearlyPrice)}</p>
            {l && <p className="text-[11.5px] text-muted-foreground">list {formatMoney(l.yearlyPrice)}{d ? <span className="ml-1 font-semibold text-success">−{d}%</span> : null}</p>}
          </div>
        );
      },
    },
    { id: "valid", header: "Valid until", csv: (r) => (r.validUntil ? fmtDate(r.validUntil) : "No end"), cell: (r) => (r.validUntil ? <span className={cn(new Date(r.validUntil).getTime() < Date.now() && "text-destructive")}>{fmtDate(r.validUntil)}</span> : <span className="text-muted-foreground">No end</span>) },
    { id: "notes", header: "Notes", csv: (r) => r.notes, cell: (r) => <span className="line-clamp-2 max-w-[220px] text-[12.5px] text-muted-foreground" title={r.notes}>{r.notes || "—"}</span> },
    { id: "by", header: "Set by", defaultHidden: true, csv: (r) => r.updatedByName, cell: (r) => r.updatedByName },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label="Edit price" onClick={() => setEditing({ row: r, kind })}><Pencil className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label="Remove price" onClick={() => setDeleting(r)}><Trash2 className="h-4 w-4" /></Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="School Pricing"
        description="Negotiated prices for individual schools. The same package can cost each school a different amount."
        icon={BadgeIndianRupee}
        actions={<Button className={cn("h-10 px-4", PRIMARY_CTA)} onClick={() => setEditing({ row: null, kind })}><Plus className="h-4 w-4" /> Set a special price</Button>}
      />
      <AdminPanel>
        <Toolbar>
          <FilterTabs
            label="Price type"
            value={kind}
            onChange={(v) => { setKind(v); setPage(1); }}
            options={[
              { value: "package", label: "Package prices", count: list.extra.totals?.package },
              { value: "feature", label: "Add-on prices", count: list.extra.totals?.feature },
            ]}
          />
          <div className="flex flex-1 items-center justify-end gap-2">
            <SearchBox placeholder="Search schools" onSearch={(v) => { setQ(v); setPage(1); }} className="max-w-xs" />
            <ExportButton onClick={() => exportCsv(list.rows, columns, `school-${kind}-pricing.csv`)} disabled={!list.rows.length} />
          </div>
        </Toolbar>
        {list.error ? (
          <ErrorBlock message={list.error} onRetry={list.reload} />
        ) : (
          <DataTable columns={columns.filter((c) => !c.defaultHidden)} rows={list.rows} rowKey={(r) => r._id} loading={list.loading && list.firstLoad} minWidth={960} empty={<EmptyBlock icon={BadgeIndianRupee} title="No special prices yet" description="Every school pays list price until you set one here." />} />
        )}
        <PaginationBar pagination={list.pagination} onPage={setPage} />
      </AdminPanel>

      {editing && <PricingDialog key={editing.row?._id ?? "new"} kind={editing.kind} row={editing.row} preset={editing.row ? null : preset} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} title="Remove this special price?" description="The school goes back to the list price for future plans and add-ons. Existing subscriptions keep their agreed price." confirmLabel="Remove price" loading={busy} onConfirm={remove} />
    </div>
  );
}

function PricingDialog({ kind: initialKind, row, preset, onClose, onSaved }: { kind: Kind; row: PriceRow | null; preset: PickedSchool | null; onClose: () => void; onSaved: () => void }) {
  const packages = useSaData<PackageRecord[]>("/superadmin/subscriptions/packages");
  const features = useSaData<FeatureRecord[]>("/superadmin/subscriptions/features");
  const [kind, setKind] = useState<Kind>(initialKind);
  const [school, setSchool] = useState<PickedSchool | null>(row ? { schoolId: row.schoolId, schoolName: row.school?.schoolName ?? "School", schoolCode: row.school?.schoolCode } : preset);
  const [packageId, setPackageId] = useState(row?.packageId ?? "");
  const [featureKey, setFeatureKey] = useState(row?.featureKey ?? "");
  const [monthly, setMonthly] = useState(row ? String(row.monthlyPrice) : "");
  const [yearly, setYearly] = useState(row ? String(row.yearlyPrice) : "");
  const [oneTime, setOneTime] = useState(row?.defaultPrice ? String(row.defaultPrice) : "0");
  const [validUntil, setValidUntil] = useState(row?.validUntil ? dateInput(row.validUntil) : "");
  const [notes, setNotes] = useState(row?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const pkg = packages.data?.find((p) => p._id === packageId);
  const feat = features.data?.find((f) => f.key === featureKey);
  const list = kind === "package" ? pkg : feat;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!school) er.school = "Choose a school.";
    if (kind === "package" && !packageId) er.item = "Choose a package.";
    if (kind === "feature" && !featureKey) er.item = "Choose an add-on.";
    if (monthly === "" || Number(monthly) < 0) er.monthly = "Enter the monthly price.";
    if (yearly === "" || Number(yearly) < 0) er.yearly = "Enter the yearly price.";
    if (validUntil && new Date(`${validUntil}T23:59:59+05:30`).getTime() < Date.now()) er.validUntil = "Choose a future date.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const res = await saRequest("/superadmin/subscriptions/pricing", {
        method: "POST",
        body: {
          type: kind,
          schoolId: school!.schoolId,
          ...(kind === "package" ? { packageId } : { featureKey, defaultPrice: Number(oneTime) || 0 }),
          monthlyPrice: Number(monthly),
          yearlyPrice: Number(yearly),
          validUntil: validUntil ? new Date(`${validUntil}T23:59:59+05:30`).toISOString() : null,
          notes: notes.trim(),
        },
      });
      toast.success(res.message);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setBusy(false);
    }
  };

  const hint = (listPrice: number | undefined, value: string) => {
    if (listPrice == null) return undefined;
    const d = pct(listPrice, Number(value));
    return `List ${formatMoney(listPrice)}${value !== "" && d ? ` · ${d}% off` : ""}`;
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[600px] max-lg:max-h-[92vh] max-lg:overflow-hidden max-lg:pb-0">
        <header className="flex items-start gap-3.5 border-b border-border/60 px-5 pt-5 pb-4 pr-12 sm:px-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20"><BadgeIndianRupee className="h-5 w-5" /></span>
          <div>
            <DialogTitle className="font-heading text-[18px] font-bold tracking-tight">{row ? "Edit special price" : "Set a special price"}</DialogTitle>
            <DialogDescription className="text-[13px]">Prices are before tax and only apply to this school.</DialogDescription>
          </div>
        </header>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 py-5 sm:grid-cols-2 sm:px-6">
            {!row && (
              <FormField label="Price for" htmlFor="sp-kind" className="sm:col-span-2">
                <Segmented value={kind} onChange={setKind} label="Price for" options={[{ value: "package", label: <span className="inline-flex items-center gap-1.5"><Package className="h-3.5 w-3.5" /> A package</span> }, { value: "feature", label: <span className="inline-flex items-center gap-1.5"><Puzzle className="h-3.5 w-3.5" /> An add-on</span> }]} />
              </FormField>
            )}
            <FormField label="School" htmlFor="sp-school" error={errors.school} className="sm:col-span-2">
              {row ? <p className="flex h-10 items-center rounded-xl bg-muted/50 px-3 text-[13.5px] font-medium ring-1 ring-border">{school?.schoolName}</p> : <SchoolPicker id="sp-school" value={school} onChange={setSchool} invalid={!!errors.school} />}
            </FormField>
            <FormField label={kind === "package" ? "Package" : "Add-on"} htmlFor="sp-item" error={errors.item} className="sm:col-span-2">
              {kind === "package" ? (
                <Select value={packageId} onValueChange={(v) => v && setPackageId(v)} disabled={!!row}>
                  <SelectTrigger id="sp-item" aria-invalid={!!errors.item} className={cn(fieldClass, "w-full")}><SelectValue placeholder="Choose a package" /></SelectTrigger>
                  <SelectContent>{(packages.data ?? []).filter((p) => p.status !== "archived").map((p) => <SelectItem key={p._id} value={p._id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              ) : (
                <Select value={featureKey} onValueChange={(v) => v && setFeatureKey(v)} disabled={!!row}>
                  <SelectTrigger id="sp-item" aria-invalid={!!errors.item} className={cn(fieldClass, "w-full")}><SelectValue placeholder="Choose an add-on" /></SelectTrigger>
                  <SelectContent>{(features.data ?? []).filter((f) => !f.isCore).map((f) => <SelectItem key={f.key} value={f.key}>{f.name}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </FormField>
            <FormField label="Monthly price (₹)" htmlFor="sp-m" error={errors.monthly} hint={hint(list?.monthlyPrice, monthly)}>
              <Input id="sp-m" inputMode="decimal" value={monthly} aria-invalid={!!errors.monthly} onChange={(e) => setMonthly(e.target.value.replace(/[^\d.]/g, ""))} className={fieldClass} />
            </FormField>
            <FormField label="Yearly price (₹)" htmlFor="sp-y" error={errors.yearly} hint={hint(list?.yearlyPrice, yearly)}>
              <Input id="sp-y" inputMode="decimal" value={yearly} aria-invalid={!!errors.yearly} onChange={(e) => setYearly(e.target.value.replace(/[^\d.]/g, ""))} className={fieldClass} />
            </FormField>
            {kind === "feature" && (
              <FormField label="One-time price (₹)" htmlFor="sp-d" hint={feat ? `List ${formatMoney(feat.defaultPrice)} · 0 = not sold one-time` : undefined}>
                <Input id="sp-d" inputMode="decimal" value={oneTime} onChange={(e) => setOneTime(e.target.value.replace(/[^\d.]/g, ""))} className={fieldClass} />
              </FormField>
            )}
            <FormField label="Valid until (optional)" htmlFor="sp-valid" error={errors.validUntil} hint="After this date the list price applies again.">
              <Input id="sp-valid" type="date" value={validUntil} aria-invalid={!!errors.validUntil} onChange={(e) => setValidUntil(e.target.value)} className={fieldClass} />
            </FormField>
            <FormField label="Notes" htmlFor="sp-notes" className="sm:col-span-2">
              <Textarea id="sp-notes" value={notes} maxLength={300} rows={2} onChange={(e) => setNotes(e.target.value)} className="rounded-xl" placeholder="e.g. Agreed in the March meeting, 3-branch group" />
            </FormField>
          </div>
          <footer className="flex justify-end gap-2 border-t border-border/60 bg-muted/30 px-5 py-3.5 sm:px-6">
            <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" className={cn("h-10 px-5", PRIMARY_CTA)} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save price</Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function SchoolPricingPage() {
  return (
    <Suspense>
      <PricingInner />
    </Suspense>
  );
}
