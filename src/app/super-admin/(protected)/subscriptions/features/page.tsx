"use client";

import { useMemo, useState } from "react";
import { EyeOff, Lock, Pencil, Plus, Puzzle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { FEATURE_CATEGORIES, FEATURE_CATEGORY_LABELS, MODULE_ROUTES, formatMoney } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, PRIMARY_CTA, StatusPill } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, SearchBox, Toolbar, useSaData } from "@/components/partners/admin/kit";
import { CATEGORY_TINT, FeatureIcon } from "@/components/subscriptions/shared/icons";
import { FeatureDialog } from "@/components/subscriptions/admin/FeatureDialog";
import type { FeatureRecord } from "@/components/subscriptions/shared/types";

type Cat = "all" | (typeof FEATURE_CATEGORIES)[number];
const STATUS_LABEL = { active: ["Active", "success"], coming_soon: ["Coming soon", "info"], inactive: ["Inactive", "neutral"] } as const;

export default function FeatureCatalogPage() {
  const { data, error, loading, reload } = useSaData<FeatureRecord[]>("/superadmin/subscriptions/features");
  const [cat, setCat] = useState<Cat>("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<FeatureRecord | null>(null);
  const [dialogKey, setDialogKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<FeatureRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const catalog = useMemo(() => data ?? [], [data]);
  const names = useMemo(() => new Map(catalog.map((f) => [f.key, f.name])), [catalog]);

  const rows = catalog.filter((f) => (cat === "all" || f.category === cat) && (!q || `${f.name} ${f.key} ${f.description}`.toLowerCase().includes(q.toLowerCase())));

  const open = (f: FeatureRecord | null) => {
    setEditing(f);
    setDialogKey((k) => k + 1);
    setDialogOpen(true);
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      const res = await saRequest(`/superadmin/subscriptions/features/${deleting._id}`, { method: "DELETE" });
      toast.success(res.message);
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete.");
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<FeatureRecord>[] = [
    {
      id: "feature",
      header: "Feature",
      pinned: true,
      csv: (f) => f.name,
      cell: (f) => (
        <div className="flex items-center gap-3">
          <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", CATEGORY_TINT[f.category])}>
            <FeatureIcon name={f.icon} />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-semibold text-foreground">
              {f.name}
              {f.isCore && <StatusPill label="Core" tone="progress" />}
              {f.visibility === "private" && <EyeOff className="h-3.5 w-3.5 text-muted-foreground" aria-label="Private" />}
            </p>
            <p className="max-w-[280px] truncate text-[12px] text-muted-foreground" title={f.description}>
              <span className="font-mono">{f.key}</span> · {f.description || "No description"}
            </p>
          </div>
        </div>
      ),
    },
    { id: "category", header: "Category", csv: (f) => FEATURE_CATEGORY_LABELS[f.category as keyof typeof FEATURE_CATEGORY_LABELS] ?? f.category, cell: (f) => <span className="text-[12.5px]">{FEATURE_CATEGORY_LABELS[f.category as keyof typeof FEATURE_CATEGORY_LABELS] ?? f.category}</span> },
    { id: "monthly", header: "Monthly", csv: (f) => f.monthlyPrice, className: "tabular-nums text-right", headerClassName: "text-right", cell: (f) => (f.isCore ? <span className="text-muted-foreground">Included</span> : formatMoney(f.monthlyPrice)) },
    { id: "yearly", header: "Yearly", csv: (f) => f.yearlyPrice, className: "tabular-nums text-right", headerClassName: "text-right", cell: (f) => (f.isCore ? "—" : formatMoney(f.yearlyPrice)) },
    { id: "default", header: "One-time", csv: (f) => f.defaultPrice, className: "tabular-nums text-right", headerClassName: "text-right", cell: (f) => (f.defaultPrice > 0 ? formatMoney(f.defaultPrice) : <span className="text-muted-foreground">—</span>) },
    {
      id: "status",
      header: "Status",
      csv: (f) => f.status,
      cell: (f) => {
        const [label, tone] = STATUS_LABEL[f.status] ?? [f.status, "neutral"];
        return <StatusPill label={label} tone={tone} />;
      },
    },
    {
      id: "deps",
      header: "Depends on",
      csv: (f) => f.dependencies.map((d) => names.get(d) ?? d).join("; "),
      cell: (f) => (f.dependencies.length ? <span className="text-[12.5px]">{f.dependencies.map((d) => names.get(d) ?? d).join(", ")}</span> : <span className="text-muted-foreground">—</span>),
    },
    {
      id: "modules",
      header: "Unlocks",
      defaultHidden: true,
      csv: (f) => f.moduleKeys.join("; "),
      cell: (f) => (f.moduleKeys.length ? <span className="text-[12.5px]">{f.moduleKeys.map((m) => MODULE_ROUTES[m]?.label ?? m).join(", ")}</span> : <span className="text-muted-foreground">—</span>),
    },
    { id: "packages", header: "In packages", csv: (f) => (f.packages ?? []).join("; "), cell: (f) => (f.packages?.length ? <span className="text-[12.5px]">{f.packages.join(", ")}</span> : <span className="text-muted-foreground">None</span>) },
    { id: "licenses", header: "Add-on licenses", csv: (f) => f.activeLicenses ?? 0, className: "tabular-nums text-right", headerClassName: "text-right", cell: (f) => f.activeLicenses ?? 0 },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (f) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Edit ${f.name}`} onClick={() => open(f)}>
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${f.name}`} onClick={() => setDeleting(f)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];
  const visible = columns.filter((c) => !c.defaultHidden);
  const counts = Object.fromEntries(FEATURE_CATEGORIES.map((c) => [c, catalog.filter((f) => f.category === c).length]));

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Feature Catalog"
        description="Every feature you can put in a package or sell as an add-on, with its default prices."
        icon={Puzzle}
        actions={
          <Button className={cn("h-10 px-4", PRIMARY_CTA)} onClick={() => open(null)}>
            <Plus className="h-4 w-4" /> Add feature
          </Button>
        }
      />
      <AdminPanel>
        <Toolbar>
          <FilterTabs
            label="Category"
            value={cat}
            onChange={setCat}
            options={[{ value: "all", label: "All", count: catalog.length }, ...FEATURE_CATEGORIES.map((c) => ({ value: c as Cat, label: FEATURE_CATEGORY_LABELS[c], count: counts[c] }))]}
          />
          <div className="flex flex-1 items-center justify-end gap-2">
            <SearchBox placeholder="Search features" onSearch={setQ} className="max-w-xs" />
            <ExportButton onClick={() => exportCsv(rows, columns, "feature-catalog.csv")} disabled={!rows.length} />
          </div>
        </Toolbar>
        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : (
          <DataTable
            columns={visible}
            rows={rows}
            rowKey={(f) => f._id}
            loading={loading && !data}
            minWidth={1150}
            empty={<EmptyBlock icon={Puzzle} title={q ? "No features match" : "No features yet"} description={q ? "Try a different search." : "Add your first feature to start building packages."} />}
          />
        )}
        <p className="flex items-center gap-1.5 border-t border-border/60 px-5 py-3 text-[12px] text-muted-foreground">
          <Lock className="h-3.5 w-3.5" aria-hidden /> Prices are before tax. A feature used by a package, school or license can&apos;t be deleted; set it Inactive instead.
        </p>
      </AdminPanel>

      {dialogOpen && <FeatureDialog key={dialogKey} open={dialogOpen} feature={editing} catalog={catalog} onOpenChange={setDialogOpen} onSaved={reload} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="This removes the feature from the catalog. It only works if no package, school or license uses it."
        confirmLabel="Delete feature"
        loading={busy}
        onConfirm={remove}
      />
    </div>
  );
}
