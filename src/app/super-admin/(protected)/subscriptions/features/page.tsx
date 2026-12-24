"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, EyeOff, FolderTree, GripVertical, LayoutList, Link2, Lock, Pencil, Plus, Puzzle, Rows3, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { categoryName, formatMoney, groupByCategory, type CategoryRecord } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, PRIMARY_CTA, StatusPill } from "@/components/super-admin/ui";
import { DataTable, ExportButton, exportCsv, type Column } from "@/components/super-admin/DataTable";
import { FilterTabs, SearchBox, Toolbar, useSaData } from "@/components/partners/admin/kit";
import { Segmented } from "@/components/partners/admin/forms";
import { FeatureIcon, TONE_DOT, categoryTint } from "@/components/subscriptions/shared/icons";
import { FeatureDialog } from "@/components/subscriptions/admin/FeatureDialog";
import { CategoryManager } from "@/components/subscriptions/admin/CategoryManager";
import { useDragOrder } from "@/components/subscriptions/admin/useDragOrder";
import type { FeatureRecord } from "@/components/subscriptions/shared/types";

type StatusFilter = "all" | FeatureRecord["status"];
type Category = CategoryRecord & { features?: number };
const STATUS_LABEL = { active: ["Active", "success"], coming_soon: ["Coming soon", "info"], inactive: ["Disabled", "neutral"] } as const;

export default function FeatureCatalogPage() {
  const { data, error, loading, reload } = useSaData<FeatureRecord[]>("/superadmin/subscriptions/features");
  const cats = useSaData<Category[]>("/superadmin/subscriptions/categories");
  const [view, setView] = useState<"board" | "table">("board");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<FeatureRecord | null>(null);
  const [newIn, setNewIn] = useState<string | undefined>();
  const [dialogKey, setDialogKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);
  const [deleting, setDeleting] = useState<FeatureRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Record<string, FeatureRecord["status"]>>({});
  const catalog = useMemo(() => (data ?? []).map((f) => (pending[f._id] ? { ...f, status: pending[f._id] } : f)), [data, pending]);
  const categories = useMemo(() => cats.data ?? [], [cats.data]);
  const names = useMemo(() => new Map(catalog.map((f) => [f.key, f.name])), [catalog]);

  const needle = q.trim().toLowerCase();
  const rows = catalog.filter(
    (f) =>
      (cat === "all" || f.category === cat) &&
      (status === "all" || f.status === status) &&
      (!needle || `${f.name} ${f.key} ${f.description} ${f.pagePaths.join(" ")} ${f.apiPaths.join(" ")}`.toLowerCase().includes(needle)),
  );
  const filtered = !!needle || status !== "all";
  const groups = groupByCategory(rows, categories).filter((g) => cat === "all" || g.key === cat);

  const reloadAll = () => {
    reload();
    cats.reload();
  };

  const open = (f: FeatureRecord | null, category?: string) => {
    setEditing(f);
    setNewIn(category);
    setDialogKey((k) => k + 1);
    setDialogOpen(true);
  };

  const setEnabled = async (f: FeatureRecord, on: boolean) => {
    const next = on ? "active" : "inactive";
    setPending((p) => ({ ...p, [f._id]: next }));
    try {
      await saRequest(`/superadmin/subscriptions/features/${f._id}`, { method: "PATCH", body: { status: next } });
      toast.success(`${f.name} ${on ? "enabled" : "disabled"}.`);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setPending((p) => {
        const next = { ...p };
        delete next[f._id];
        return next;
      });
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      const res = await saRequest(`/superadmin/subscriptions/features/${deleting._id}`, { method: "DELETE" });
      toast.success(res.message);
      setDeleting(null);
      reloadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete.");
    } finally {
      setBusy(false);
    }
  };

  const unlocks = (f: FeatureRecord) => [...f.pagePaths, ...f.apiPaths];
  const columns: Column<FeatureRecord>[] = [
    {
      id: "feature",
      header: "Feature",
      pinned: true,
      csv: (f) => f.name,
      cell: (f) => (
        <div className="flex items-center gap-3">
          <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", categoryTint(f.category, categories))}>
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
    { id: "category", header: "Category", csv: (f) => categoryName(f.category, categories), cell: (f) => <span className="text-[12.5px]">{categoryName(f.category, categories)}</span> },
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
      id: "unlocks",
      header: "Unlocks",
      csv: (f) => unlocks(f).join("; "),
      cell: (f) => (unlocks(f).length ? <span className="font-mono text-[11.5px]">{unlocks(f).join(", ")}</span> : <span className="text-muted-foreground">—</span>),
    },
    { id: "packages", header: "In packages", csv: (f) => (f.packages ?? []).join("; "), cell: (f) => (f.packages?.length ? <span className="text-[12.5px]">{f.packages.join(", ")}</span> : <span className="text-muted-foreground">None</span>) },
    { id: "licenses", header: "Add-on licenses", csv: (f) => f.activeLicenses ?? 0, className: "tabular-nums text-right", headerClassName: "text-right", cell: (f) => f.activeLicenses ?? 0 },
    {
      id: "actions",
      header: "",
      pinned: true,
      className: "text-right",
      cell: (f) => <RowActions f={f} onEdit={() => open(f)} onDelete={() => setDeleting(f)} />,
    },
  ];

  const counts = {
    all: catalog.length,
    active: catalog.filter((f) => f.status === "active").length,
    coming_soon: catalog.filter((f) => f.status === "coming_soon").length,
    inactive: catalog.filter((f) => f.status === "inactive").length,
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Feature Catalog"
        description="Every feature you can put in a package or sell as an add-on. Turn features on or off, group them and set what each one unlocks."
        icon={Puzzle}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-10 rounded-xl px-4" onClick={() => setCatsOpen(true)}>
              <FolderTree className="h-4 w-4" /> Categories
            </Button>
            <Button className={cn("h-10 px-4", PRIMARY_CTA)} onClick={() => open(null)} disabled={!categories.length}>
              <Plus className="h-4 w-4" /> Add feature
            </Button>
          </div>
        }
      />
      <AdminPanel>
        <Toolbar>
          <FilterTabs
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              { value: "all", label: "All", count: counts.all },
              { value: "active", label: "Active", count: counts.active },
              { value: "coming_soon", label: "Coming soon", count: counts.coming_soon },
              { value: "inactive", label: "Disabled", count: counts.inactive },
            ]}
          />
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            <SearchBox placeholder="Search name, key or path" onSearch={setQ} className="max-w-xs" />
            <Segmented
              value={view}
              onChange={setView}
              label="View"
              options={[
                { value: "board", label: <span className="inline-flex items-center gap-1.5"><Rows3 className="h-3.5 w-3.5" /> Board</span> },
                { value: "table", label: <span className="inline-flex items-center gap-1.5"><LayoutList className="h-3.5 w-3.5" /> Table</span> },
              ]}
            />
            <ExportButton onClick={() => exportCsv(rows, columns.filter((c) => c.id !== "actions"), "feature-catalog.csv")} disabled={!rows.length} />
          </div>
        </Toolbar>
        <div className="flex gap-1.5 overflow-x-auto border-b border-border/60 px-5 py-2.5" role="group" aria-label="Category">
          {[{ key: "all", name: "All categories", color: undefined as CategoryRecord["color"] | undefined }, ...categories].map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={cat === c.key}
              onClick={() => setCat(c.key)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium ring-1 transition-colors",
                cat === c.key ? "bg-primary/10 text-primary ring-primary/40" : "text-muted-foreground ring-border hover:bg-muted",
              )}
            >
              {c.color && <span className={cn("h-2 w-2 rounded-full", TONE_DOT[c.color])} aria-hidden />}
              {c.name}
            </button>
          ))}
        </div>

        {error && !data ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : view === "table" ? (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(f) => f._id}
            loading={loading && !data}
            minWidth={1250}
            empty={<EmptyBlock icon={Puzzle} title={q ? "No features match" : "No features yet"} description={q ? "Try a different search." : "Add your first feature to start building packages."} />}
          />
        ) : loading && !data ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted/60" />)}
          </div>
        ) : groups.length === 0 ? (
          <EmptyBlock icon={Puzzle} title={filtered ? "No features match" : "No features yet"} description={filtered ? "Try a different search or filter." : "Add your first feature to start building packages."} />
        ) : (
          <div className="grid grid-cols-1 gap-4 p-4 sm:p-5">
            {groups.map((g) => {
              const category = categories.find((c) => c.key === g.key);
              return (
                <CategoryBoard
                  key={g.key}
                  title={g.name}
                  tone={category?.color}
                  description={category?.description}
                  features={g.items}
                  categories={categories}
                  reorderable={!filtered}
                  onAdd={category ? () => open(null, category.key) : undefined}
                  onEdit={(f) => open(f)}
                  onDelete={setDeleting}
                  onToggle={setEnabled}
                  onReordered={reload}
                />
              );
            })}
          </div>
        )}
        <p className="flex items-center gap-1.5 border-t border-border/60 px-5 py-3 text-[12px] text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden /> Prices are before tax. Disabled features can&apos;t be bought or added to packages. A feature used by a package, school or license can&apos;t be deleted; disable it instead.
        </p>
      </AdminPanel>

      {dialogOpen && (
        <FeatureDialog key={dialogKey} open={dialogOpen} feature={editing} catalog={catalog} categories={categories} defaultCategory={newIn} onOpenChange={setDialogOpen} onSaved={reloadAll} />
      )}
      <CategoryManager open={catsOpen} categories={categories} onOpenChange={setCatsOpen} onChanged={reloadAll} />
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

function RowActions({ f, onEdit, onDelete }: { f: FeatureRecord; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Edit ${f.name}`} onClick={onEdit}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${f.name}`} onClick={onDelete}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

function CategoryBoard({
  title,
  tone,
  description,
  features,
  categories,
  reorderable,
  onAdd,
  onEdit,
  onDelete,
  onToggle,
  onReordered,
}: {
  title: string;
  tone?: CategoryRecord["color"];
  description?: string;
  features: FeatureRecord[];
  categories: CategoryRecord[];
  reorderable: boolean;
  onAdd?: () => void;
  onEdit: (f: FeatureRecord) => void;
  onDelete: (f: FeatureRecord) => void;
  onToggle: (f: FeatureRecord, on: boolean) => void;
  onReordered: () => void;
}) {
  const order = useDragOrder(features, (f) => f._id, async (ids) => {
    try {
      await saRequest("/superadmin/subscriptions/features/reorder", { method: "PUT", body: { ids } });
      onReordered();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save the order.");
    }
  });
  return (
    <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-border/60" aria-label={title}>
      <header className="flex items-center gap-2.5 border-b border-border/60 bg-muted/30 px-4 py-3">
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", tone ? TONE_DOT[tone] : "bg-slate-400")} aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[14px] font-semibold">
            {title} <span className="ml-1 text-[12px] font-normal text-muted-foreground">{features.length}</span>
          </h2>
          {description && <p className="truncate text-[11.5px] text-muted-foreground">{description}</p>}
        </div>
        {onAdd && (
          <Button variant="ghost" size="sm" className="h-8 rounded-lg" onClick={onAdd}>
            <Plus className="h-3.5 w-3.5" /> Add
          </Button>
        )}
      </header>
      <ul className="divide-y divide-border/60">
        {order.ordered.map((f) => {
          const paths = f.pagePaths.length + f.apiPaths.length;
          const row = reorderable ? order.rowProps(f._id) : {};
          return (
            <li key={f._id} {...row} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 transition data-[dragging]:bg-primary/5 data-[dragging]:opacity-60 sm:flex-nowrap sm:px-4">
              {reorderable && (
                <span className="hidden cursor-grab text-muted-foreground/50 active:cursor-grabbing sm:block" aria-hidden>
                  <GripVertical className="h-4 w-4" />
                </span>
              )}
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", categoryTint(f.category, categories), f.status === "inactive" && "opacity-50 grayscale")}>
                <FeatureIcon name={f.icon} />
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("flex flex-wrap items-center gap-1.5 text-[13.5px] font-semibold", f.status === "inactive" && "text-muted-foreground")}>
                  {f.name}
                  {f.isCore && <StatusPill label="Core" tone="progress" />}
                  {f.status === "coming_soon" && <StatusPill label="Coming soon" tone="info" />}
                  {f.visibility === "private" && <EyeOff className="h-3.5 w-3.5 text-muted-foreground" aria-label="Private" />}
                </p>
                <p className="truncate text-[12px] text-muted-foreground" title={f.description}>
                  <span className="font-mono">{f.key}</span>
                  {f.isCore ? " · Included in every plan" : ` · ${formatMoney(f.monthlyPrice)}/mo · ${formatMoney(f.yearlyPrice)}/yr`}
                  {paths > 0 && (
                    <span className="ml-1.5 inline-flex items-center gap-0.5" title={[...f.pagePaths, ...f.apiPaths].join("\n")}>
                      · <Link2 className="h-3 w-3" /> {paths} path{paths === 1 ? "" : "s"}
                    </span>
                  )}
                </p>
                {!!f.packages?.length && (
                  <p className="mt-1 flex flex-wrap gap-1">
                    {f.packages.map((p) => (
                      <span key={p} className="rounded-md bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">{p}</span>
                    ))}
                  </p>
                )}
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {reorderable && (
                  <>
                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Move ${f.name} up`} disabled={order.isFirst(f._id)} onClick={() => order.move(f._id, -1)}>
                      <ChevronUp className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label={`Move ${f.name} down`} disabled={order.isLast(f._id)} onClick={() => order.move(f._id, 1)}>
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </>
                )}
                <Switch checked={f.status !== "inactive"} onCheckedChange={(v) => onToggle(f, v)} aria-label={`${f.name} enabled`} className="mx-1.5" />
                <RowActions f={f} onEdit={() => onEdit(f)} onDelete={() => onDelete(f)} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
