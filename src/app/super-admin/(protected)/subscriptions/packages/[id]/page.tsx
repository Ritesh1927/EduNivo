"use client";

import { use, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import Link from "next/link";
import {
  ArrowDown, ArrowLeft, ArrowUp, Check, Eye, GripVertical, ImageUp, ListOrdered, Loader2, Lock, Package, Palette, Plus, Rocket, Save, Search, Star, StickyNote,
  ToggleRight, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import {
  HEX_COLOR_RE, PACKAGE_BADGE_PRESETS, PACKAGE_COLORS, PACKAGE_ICON_MAX_BYTES, PACKAGE_ICON_NAMES, categoryName, formatMoney, groupByCategory, type CategoryRecord,
} from "@/lib/subscriptions/options";
import { AdminPanel, ErrorBlock, PRIMARY_CTA, SURFACE } from "@/components/super-admin/ui";
import { useSaData } from "@/components/partners/admin/kit";
import { FormField, Segmented, fieldClass } from "@/components/partners/admin/forms";
import { FeatureIcon, PACKAGE_THEME, PackageIcon, categoryTint, packageTheme } from "@/components/subscriptions/shared/icons";
import { PackageStatus } from "@/components/subscriptions/shared/status";
import type { FeatureRecord, PackageRecord } from "@/components/subscriptions/shared/types";

// Package builder: drag features from the catalog into the package (or use
// the + buttons / the toggle grid), reorder, set prices and the look of the
// plan card, preview it exactly as schools see it, then save or enable.
// Packages differ only by their features -- there's no user or student limit.

type Draft = Pick<PackageRecord, "name" | "tagline" | "description" | "color" | "featureKeys" | "isPopular" | "badge" | "icon" | "iconImage" | "ctaLabel" | "notes" | "visibility"> & {
  monthlyPrice: string;
  yearlyPrice: string;
  highlights: string;
};

function toDraft(p: PackageRecord): Draft {
  return {
    name: p.name,
    tagline: p.tagline,
    description: p.description,
    color: p.color,
    featureKeys: p.featureKeys,
    isPopular: p.isPopular,
    badge: p.badge ?? "",
    icon: p.icon || "Sparkles",
    iconImage: p.iconImage ?? "",
    ctaLabel: p.ctaLabel ?? "",
    notes: p.notes ?? "",
    visibility: p.visibility ?? "public",
    highlights: (p.highlights ?? []).join("\n"),
    monthlyPrice: String(p.monthlyPrice),
    yearlyPrice: String(p.yearlyPrice),
  };
}

export default function PackageBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const pkg = useSaData<PackageRecord>(`/superadmin/subscriptions/packages/${id}`);
  const features = useSaData<FeatureRecord[]>("/superadmin/subscriptions/features");
  const cats = useSaData<CategoryRecord[]>("/superadmin/subscriptions/categories");
  if (pkg.error && !pkg.data) return <AdminPanel><ErrorBlock message={pkg.error} onRetry={pkg.reload} /></AdminPanel>;
  if (!pkg.data || !features.data || !cats.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72 rounded-xl" />
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[340px_1fr_320px]">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[520px] rounded-2xl" />)}</div>
      </div>
    );
  }
  return <Builder key={pkg.data._id + (pkg.data.updatedAt ?? "")} pkg={pkg.data} catalog={features.data} categories={cats.data} onSaved={pkg.reload} />;
}

function Builder({ pkg, catalog, categories, onSaved }: { pkg: PackageRecord; catalog: FeatureRecord[]; categories: CategoryRecord[]; onSaved: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(pkg));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [gridQ, setGridQ] = useState("");
  const [gridFilter, setGridFilter] = useState<"all" | "on" | "off">("all");
  const [mode, setMode] = useState<"grid" | "order">("grid");
  const [saving, setSaving] = useState<"" | "save" | "publish">("");
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const byKey = useMemo(() => new Map(catalog.map((f) => [f.key, f])), [catalog]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(pkg));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const included = new Set(draft.featureKeys);

  const add = (key: string, at?: number) => {
    if (included.has(key)) return;
    const next = [...draft.featureKeys];
    const pulled: string[] = [];
    const visit = (k: string) => {
      for (const d of byKey.get(k)?.dependencies ?? []) {
        if (!next.includes(d) && !pulled.includes(d)) {
          visit(d);
          pulled.push(d);
        }
      }
    };
    visit(key);
    const insert = [...pulled, key];
    if (at === undefined || at > next.length) next.push(...insert);
    else next.splice(at, 0, ...insert);
    set("featureKeys", next);
    if (pulled.length) toast.info(`Also added ${pulled.map((p) => byKey.get(p)?.name ?? p).join(", ")} (required by ${byKey.get(key)?.name}).`);
  };

  const remove = (key: string) => {
    const f = byKey.get(key);
    if (f?.isCore) return toast.error(`${f.name} is a core feature and is part of every package.`);
    const dependents = draft.featureKeys.filter((k) => byKey.get(k)?.dependencies.includes(key));
    if (dependents.length) return toast.error(`${dependents.map((d) => byKey.get(d)?.name ?? d).join(", ")} ${dependents.length === 1 ? "needs" : "need"} ${f?.name}. Remove ${dependents.length === 1 ? "it" : "them"} first.`);
    set("featureKeys", draft.featureKeys.filter((k) => k !== key));
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to > draft.featureKeys.length || from === to || from + 1 === to) return;
    const next = [...draft.featureKeys];
    const [k] = next.splice(from, 1);
    next.splice(to > from ? to - 1 : to, 0, k);
    set("featureKeys", next);
  };

  const onDropList = (e: DragEvent, index?: number) => {
    e.preventDefault();
    setDropActive(false);
    setOverIndex(null);
    const key = e.dataTransfer.getData("text/x-feature") || dragKey;
    if (!key) return;
    const from = draft.featureKeys.indexOf(key);
    if (from >= 0) move(from, index ?? draft.featureKeys.length);
    else add(key, index);
    setDragKey(null);
  };

  const validate = (publishing: boolean) => {
    const e: Record<string, string> = {};
    if (draft.name.trim().length < 2) e.name = "Enter a package name.";
    for (const k of ["monthlyPrice", "yearlyPrice"] as const) {
      const n = Number(draft[k]);
      if (draft[k] === "" || Number.isNaN(n) || n < 0) e[k] = "Enter 0 or more.";
    }
    if (!PACKAGE_COLORS.includes(draft.color as (typeof PACKAGE_COLORS)[number]) && !HEX_COLOR_RE.test(draft.color)) e.color = "Enter a colour like #4f46e5.";
    if (publishing && draft.featureKeys.length === 0) e.features = "Add at least one feature before enabling.";
    if (publishing && Number(draft.monthlyPrice) <= 0 && Number(draft.yearlyPrice) <= 0) e.monthlyPrice = "Set a price before enabling.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async (publish: boolean) => {
    if (!validate(publish)) return toast.error("Check the highlighted fields.");
    setSaving(publish ? "publish" : "save");
    try {
      const res = await saRequest(`/superadmin/subscriptions/packages/${pkg._id}`, {
        method: "PATCH",
        body: {
          name: draft.name.trim(),
          tagline: draft.tagline.trim(),
          description: draft.description.trim(),
          color: draft.color,
          featureKeys: draft.featureKeys,
          isPopular: draft.isPopular,
          badge: draft.badge.trim(),
          icon: draft.icon,
          iconImage: draft.iconImage,
          ctaLabel: draft.ctaLabel.trim(),
          notes: draft.notes.trim(),
          visibility: draft.visibility,
          highlights: draft.highlights.split("\n").map((h) => h.trim()).filter(Boolean).slice(0, 8),
          monthlyPrice: Number(draft.monthlyPrice),
          yearlyPrice: Number(draft.yearlyPrice),
          ...(publish ? { status: "published" } : {}),
        },
      });
      toast.success(publish ? "Package enabled." : res.message || "Saved.");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving("");
    }
  };

  const usable = catalog.filter((f) => f.status !== "inactive" || included.has(f.key));
  const available = usable.filter((f) => !included.has(f.key) && (!q || `${f.name} ${f.key}`.toLowerCase().includes(q.toLowerCase())));
  const gridItems = usable.filter(
    (f) => (gridFilter === "all" || (gridFilter === "on") === included.has(f.key)) && (!gridQ || `${f.name} ${f.key} ${f.description}`.toLowerCase().includes(gridQ.toLowerCase())),
  );
  const monthly = Number(draft.monthlyPrice) || 0;
  const yearly = Number(draft.yearlyPrice) || 0;
  const saving12 = monthly > 0 && yearly > 0 ? Math.round((1 - yearly / (monthly * 12)) * 100) : 0;
  const listValue = draft.featureKeys.reduce((s, k) => s + (byKey.get(k)?.monthlyPrice ?? 0), 0);
  const t = packageTheme(draft.color);
  const highlights = draft.highlights.split("\n").map((h) => h.trim()).filter(Boolean).slice(0, 8);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/super-admin/subscriptions/packages" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-border hover:bg-muted" aria-label="Back to packages">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 truncate font-heading text-[22px] font-bold tracking-tight">
              {draft.name || "Untitled package"} <PackageStatus status={pkg.status} />
            </h1>
            <p className="text-[13px] text-muted-foreground">{dirty ? "Unsaved changes" : "All changes saved"} · {pkg.schools ?? 0} school{pkg.schools === 1 ? "" : "s"} on this package keep their current features until re-assigned.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="h-10 rounded-xl" onClick={() => save(false)} disabled={!!saving || !dirty}>
            {saving === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save{pkg.status === "published" ? "" : " draft"}
          </Button>
          {pkg.status !== "published" && (
            <Button className={cn("h-10 px-4", PRIMARY_CTA)} onClick={() => save(true)} disabled={!!saving}>
              {saving === "publish" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} Save & enable
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[300px_minmax(0,1fr)_320px]">
        {/* Catalog */}
        <section className={cn(SURFACE, "flex max-h-[calc(100dvh-180px)] min-h-[420px] flex-col overflow-hidden max-xl:max-h-[480px]")} aria-label="Feature catalog">
          <header className="border-b border-border/60 p-4">
            <h2 className="text-[14px] font-semibold">Feature catalog</h2>
            <p className="text-[12px] text-muted-foreground">Drag into the package, or press +.</p>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search features" aria-label="Search catalog" className="h-9 rounded-xl pl-9" />
            </div>
          </header>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
            {groupByCategory(available, categories).map((g) => (
              <div key={g.key}>
                <p className="mb-1.5 px-1 text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">{g.name}</p>
                <ul className="space-y-1.5">
                  {g.items.map((f) => (
                    <li
                      key={f.key}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/x-feature", f.key);
                        e.dataTransfer.effectAllowed = "copyMove";
                        setDragKey(f.key);
                      }}
                      onDragEnd={() => setDragKey(null)}
                      className="group flex cursor-grab items-center gap-2.5 rounded-xl bg-card p-2 ring-1 ring-border/70 transition-shadow hover:shadow-md active:cursor-grabbing"
                    >
                      <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden />
                      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", categoryTint(f.category, categories))}>
                        <FeatureIcon name={f.icon} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold">{f.name}</p>
                        <p className="text-[11.5px] text-muted-foreground tabular-nums">{f.status === "coming_soon" ? "Coming soon" : `${formatMoney(f.monthlyPrice)}/mo`}</p>
                      </div>
                      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 rounded-lg" aria-label={`Add ${f.name}`} onClick={() => add(f.key)}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {available.length === 0 && <p className="py-10 text-center text-[13px] text-muted-foreground">{q ? "No matches." : "Every feature is in this package."}</p>}
          </div>
        </section>

        {/* Package */}
        <div className="min-w-0 space-y-5">
          <AdminPanel title="Package details" icon={Package} bodyClassName="p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Name" htmlFor="pb-name" error={errors.name}>
                <Input id="pb-name" value={draft.name} maxLength={40} aria-invalid={!!errors.name} onChange={(e) => set("name", e.target.value)} className={fieldClass} />
              </FormField>
              <FormField label="Tagline" htmlFor="pb-tag">
                <Input id="pb-tag" value={draft.tagline} maxLength={80} onChange={(e) => set("tagline", e.target.value)} className={fieldClass} placeholder="For growing schools" />
              </FormField>
              <FormField label="Description" htmlFor="pb-desc" className="sm:col-span-2">
                <Textarea id="pb-desc" value={draft.description} maxLength={400} rows={2} onChange={(e) => set("description", e.target.value)} className="rounded-xl" />
              </FormField>
              <FormField label="Monthly list price (₹)" htmlFor="pb-m" error={errors.monthlyPrice}>
                <Input id="pb-m" inputMode="decimal" value={draft.monthlyPrice} aria-invalid={!!errors.monthlyPrice} onChange={(e) => set("monthlyPrice", e.target.value.replace(/[^\d.]/g, ""))} className={fieldClass} />
              </FormField>
              <FormField label="Yearly list price (₹)" htmlFor="pb-y" error={errors.yearlyPrice} hint={saving12 > 0 ? `${saving12}% less than paying monthly` : undefined}>
                <Input id="pb-y" inputMode="decimal" value={draft.yearlyPrice} aria-invalid={!!errors.yearlyPrice} onChange={(e) => set("yearlyPrice", e.target.value.replace(/[^\d.]/g, ""))} className={fieldClass} />
              </FormField>
              <FormField label="Highlights (one per line)" htmlFor="pb-hl" hint="The key selling points on the plan card. Up to 8." className="sm:col-span-2">
                <Textarea id="pb-hl" value={draft.highlights} rows={3} onChange={(e) => set("highlights", e.target.value)} className="rounded-xl" placeholder={"Everything in Basic\nTransport & library\nPriority support"} />
              </FormField>
              <FormField label="Who can see it" htmlFor="pb-vis" hint={draft.visibility === "private" ? "Hidden from schools' plan pages. You can still assign it." : "Shown to schools on the Compare plans page when enabled."}>
                <Segmented value={draft.visibility} onChange={(v) => set("visibility", v)} label="Visibility" options={[{ value: "public", label: "Public" }, { value: "private", label: "Private" }]} />
              </FormField>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 ring-1 ring-border/60">
                <div className="py-2">
                  <p className="text-[13px] font-semibold">Recommended plan</p>
                  <p className="text-[11.5px] text-muted-foreground">Highlighted on the comparison.</p>
                </div>
                <Switch checked={draft.isPopular} onCheckedChange={(v) => set("isPopular", v)} aria-label="Recommended plan" />
              </div>
            </div>
          </AdminPanel>

          <Appearance draft={draft} set={set} error={errors.color} />

          <section
            aria-label="Features in this package"
            onDragOver={(e) => {
              if (mode !== "order") return;
              e.preventDefault();
              setDropActive(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setDropActive(false);
                setOverIndex(null);
              }
            }}
            onDrop={(e) => mode === "order" && onDropList(e)}
            className={cn(SURFACE, "overflow-hidden transition-shadow", dropActive && "ring-2 ring-primary")}
          >
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-3.5">
              <div>
                <h2 className="text-[14px] font-semibold">Included features <span className="text-muted-foreground">({draft.featureKeys.length} of {usable.length})</span></h2>
                <p className="text-[12px] text-muted-foreground">Add-on value {formatMoney(listValue)}/mo</p>
              </div>
              <Segmented
                value={mode}
                onChange={setMode}
                label="Feature view"
                options={[
                  { value: "grid", label: <span className="inline-flex items-center gap-1.5"><ToggleRight className="h-3.5 w-3.5" /> Toggles</span> },
                  { value: "order", label: <span className="inline-flex items-center gap-1.5"><ListOrdered className="h-3.5 w-3.5" /> Order</span> },
                ]}
              />
            </header>
            {errors.features && <p role="alert" className="px-5 pt-3 text-[12.5px] text-destructive">{errors.features}</p>}
            {mode === "grid" ? (
              <div className="p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[180px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={gridQ} onChange={(e) => setGridQ(e.target.value)} placeholder="Search features" aria-label="Search features" className="h-9 rounded-xl pl-9" />
                  </div>
                  <Segmented value={gridFilter} onChange={setGridFilter} label="Show" options={[{ value: "all", label: "All" }, { value: "on", label: "Included" }, { value: "off", label: "Not included" }]} />
                </div>
                <div className="space-y-4">
                  {groupByCategory(gridItems, categories).map((g) => (
                    <fieldset key={g.key}>
                      <legend className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        {g.name}
                        <span className="font-normal normal-case tracking-normal">· {g.items.filter((f) => included.has(f.key)).length}/{g.items.length}</span>
                      </legend>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {g.items.map((f) => {
                          const on = included.has(f.key);
                          return (
                            <div
                              key={f.key}
                              className={cn(
                                "flex items-center gap-2.5 rounded-xl p-2.5 ring-1 transition-colors",
                                on ? "bg-emerald-500/[0.06] ring-emerald-500/30" : "bg-card ring-border/70 hover:bg-muted/40",
                              )}
                            >
                              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", on ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground")} aria-hidden>
                                {on ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-1.5 truncate text-[13px] font-semibold">
                                  {f.name}
                                  {f.isCore && <Lock className="h-3 w-3 text-muted-foreground" aria-label="Core" />}
                                </span>
                                <span className="block truncate text-[11.5px] text-muted-foreground">{f.status === "coming_soon" ? "Coming soon" : f.isCore ? "In every plan" : `${formatMoney(f.monthlyPrice)}/mo as an add-on`}</span>
                              </span>
                              <Switch checked={on} disabled={f.isCore} onCheckedChange={(v) => (v ? add(f.key) : remove(f.key))} aria-label={`Include ${f.name}`} />
                            </div>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
                  {gridItems.length === 0 && <p className="py-8 text-center text-[13px] text-muted-foreground">No features match.</p>}
                </div>
              </div>
            ) : draft.featureKeys.length === 0 ? (
              <div className="m-4 rounded-2xl border-2 border-dashed border-border p-10 text-center text-[13px] text-muted-foreground">Drop features here</div>
            ) : (
              <ol className="divide-y divide-border/50">
                {draft.featureKeys.map((k, i) => {
                  const f = byKey.get(k);
                  return (
                    <li
                      key={k}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/x-feature", k);
                        e.dataTransfer.effectAllowed = "move";
                        setDragKey(k);
                      }}
                      onDragEnd={() => {
                        setDragKey(null);
                        setOverIndex(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setOverIndex(i);
                      }}
                      onDrop={(e) => {
                        e.stopPropagation();
                        onDropList(e, i);
                      }}
                      className={cn("flex items-center gap-3 px-4 py-2.5 transition-colors", overIndex === i && "bg-primary/5 shadow-[inset_0_2px_0_var(--primary)]", dragKey === k && "opacity-50")}
                    >
                      <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground/60" aria-hidden />
                      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", categoryTint(f?.category ?? "core", categories))}>
                        <FeatureIcon name={f?.icon ?? "Sparkles"} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate text-[13px] font-semibold">
                          {f?.name ?? k}
                          {f?.isCore && <Lock className="h-3 w-3 text-muted-foreground" aria-label="Core" />}
                        </p>
                        <p className="truncate text-[11.5px] text-muted-foreground">
                          {categoryName(f?.category ?? "core", categories)}
                          {f?.dependencies.length ? ` · needs ${f.dependencies.map((d) => byKey.get(d)?.name ?? d).join(", ")}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center">
                        <Button variant="ghost" size="icon" className="h-7 w-7 rounded-md" aria-label={`Move ${f?.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 rounded-md" aria-label={`Move ${f?.name} down`} disabled={i === draft.featureKeys.length - 1} onClick={() => move(i, i + 2)}>
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 rounded-md text-muted-foreground hover:text-destructive" aria-label={`Remove ${f?.name}`} onClick={() => remove(k)}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <AdminPanel title="Internal notes" icon={StickyNote} bodyClassName="p-5">
            <Textarea id="pb-notes" aria-label="Internal notes" value={draft.notes} maxLength={1000} rows={3} onChange={(e) => set("notes", e.target.value)} className="rounded-xl" placeholder="Only Super Admins see this. e.g. who it's for, discount rules, what changed." />
          </AdminPanel>
        </div>

        {/* Preview */}
        <aside className="xl:sticky xl:top-4 xl:self-start" aria-label="Preview">
          <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase"><Eye className="h-3.5 w-3.5" /> Preview</p>
          <div className={cn(SURFACE, "relative overflow-hidden", draft.isPopular && "ring-2 ring-primary")}>
            {(draft.badge || draft.isPopular) && (
              <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-900 shadow">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {draft.badge || "Recommended"}
              </span>
            )}
            <div className={cn("bg-gradient-to-br p-5 text-white", t.gradient)} style={t.style}>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <PackageIcon icon={draft.icon} image={draft.iconImage} className="h-6 w-6" />
              </span>
              <p className="mt-3 font-heading text-[20px] font-extrabold">{draft.name || "Package"}</p>
              <p className="text-[12.5px] text-white/80">{draft.tagline || "Your tagline"}</p>
              <p className="mt-4 font-heading text-[30px] leading-none font-extrabold tabular-nums">
                {formatMoney(monthly)}<span className="ml-1 text-[13px] font-medium text-white/75">/month</span>
              </p>
              <p className="mt-1 text-[12px] text-white/80">or {formatMoney(yearly)}/year{saving12 > 0 ? ` · save ${saving12}%` : ""}</p>
            </div>
            <div className="p-5">
              {draft.description && <p className="mb-3 text-[12.5px] text-muted-foreground">{draft.description}</p>}
              {highlights.length > 0 && (
                <ul className="mb-3 space-y-1.5 border-b border-border/60 pb-3">
                  {highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2 text-[13px] font-medium">
                      <Star className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", t.text)} /> {h}
                    </li>
                  ))}
                </ul>
              )}
              <ul className="space-y-2">
                {draft.featureKeys.slice(0, 10).map((k) => (
                  <li key={k} className="flex items-center gap-2 text-[13px]">
                    <span className={cn("flex h-5 w-5 items-center justify-center rounded-full", t.soft, t.text)}><Check className="h-3 w-3" /></span>
                    {byKey.get(k)?.name ?? k}
                  </li>
                ))}
                {draft.featureKeys.length > 10 && <li className="pl-7 text-[12.5px] font-medium text-muted-foreground">+ {draft.featureKeys.length - 10} more</li>}
                {draft.featureKeys.length === 0 && <li className="text-[12.5px] text-muted-foreground">No features yet.</li>}
              </ul>
              <span className={cn("mt-4 flex h-10 items-center justify-center rounded-xl bg-gradient-to-r text-[13.5px] font-semibold text-white", t.gradient)} style={t.style}>
                {draft.ctaLabel || `Choose ${draft.name || "plan"}`}
              </span>
              <p className="mt-3 text-center text-[11.5px] text-muted-foreground">Prices before tax{draft.visibility === "private" ? " · Private plan" : ""}</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Appearance({ draft, set, error }: { draft: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void; error?: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const custom = HEX_COLOR_RE.test(draft.color);
  const badgeCustom = !!draft.badge && !PACKAGE_BADGE_PRESETS.includes(draft.badge);

  const upload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|svg\+xml)$/.test(file.type)) return toast.error("Upload a PNG, JPG, WebP or SVG image.");
    if (file.size > PACKAGE_ICON_MAX_BYTES) return toast.error("Keep the image under 150 KB.");
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" && set("iconImage", reader.result);
    reader.onerror = () => toast.error("Couldn't read that file.");
    reader.readAsDataURL(file);
  };

  return (
    <AdminPanel title="Appearance" icon={Palette} bodyClassName="p-5 space-y-5">
      <fieldset>
        <legend className="mb-2 text-[12.5px] font-semibold text-foreground/85">Icon</legend>
        <div className="flex flex-wrap items-center gap-1.5">
          {PACKAGE_ICON_NAMES.map((n) => (
            <button
              key={n}
              type="button"
              aria-label={n}
              aria-pressed={!draft.iconImage && draft.icon === n}
              onClick={() => {
                set("icon", n);
                set("iconImage", "");
              }}
              className={cn("flex h-9 w-9 items-center justify-center rounded-lg ring-1 transition-colors", !draft.iconImage && draft.icon === n ? "bg-primary text-white ring-primary" : "text-muted-foreground ring-border hover:bg-muted")}
            >
              <PackageIcon icon={n} className="h-4 w-4" />
            </button>
          ))}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={upload} aria-label="Upload icon image" />
          <Button type="button" variant="outline" className="h-9 rounded-lg" onClick={() => fileRef.current?.click()}>
            <ImageUp className="h-4 w-4" /> Upload
          </Button>
          {draft.iconImage && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 py-1 pr-1 pl-2 ring-1 ring-primary/40">
              <PackageIcon image={draft.iconImage} className="h-6 w-6" />
              <Button type="button" variant="ghost" size="icon" className="h-7 w-7 rounded-md" aria-label="Remove uploaded icon" onClick={() => set("iconImage", "")}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </span>
          )}
        </div>
        <p className="mt-1.5 text-[11.5px] text-muted-foreground">Uploads: square PNG, JPG, WebP or SVG, up to 150 KB.</p>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-[12.5px] font-semibold text-foreground/85">Colour</legend>
        <div className="flex flex-wrap items-center gap-2">
          {PACKAGE_COLORS.map((c) => (
            <button key={c} type="button" aria-label={c} aria-pressed={draft.color === c} onClick={() => set("color", c)} className={cn("flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br ring-offset-2 ring-offset-background transition-shadow", PACKAGE_THEME[c].gradient, draft.color === c && "ring-2 ring-primary")}>
              {draft.color === c && <Check className="h-4 w-4 text-white" />}
            </button>
          ))}
          <span className={cn("ml-1 inline-flex items-center gap-1.5 rounded-full py-1 pr-2 pl-1 ring-1", custom ? "ring-primary" : "ring-border")}>
            <input
              type="color"
              aria-label="Custom colour"
              value={custom ? draft.color : "#4f46e5"}
              onChange={(e) => set("color", e.target.value)}
              className="h-7 w-7 cursor-pointer rounded-full border-0 bg-transparent p-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
            />
            <Input
              aria-label="Custom colour hex"
              value={custom ? draft.color : ""}
              placeholder="#4f46e5"
              maxLength={7}
              onChange={(e) => {
                const v = e.target.value.trim();
                set("color", v.startsWith("#") ? v : `#${v}`);
              }}
              className="h-7 w-[86px] rounded-md border-0 px-1 font-mono text-[12px] shadow-none focus-visible:ring-0"
            />
          </span>
        </div>
        {error && <p className="mt-1.5 text-[12px] text-destructive">{error}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset>
          <legend className="mb-2 text-[12.5px] font-semibold text-foreground/85">Badge</legend>
          <div className="flex flex-wrap gap-1.5">
            {["", ...PACKAGE_BADGE_PRESETS].map((b) => (
              <button
                key={b || "none"}
                type="button"
                aria-pressed={draft.badge === b}
                onClick={() => set("badge", b)}
                className={cn("rounded-full px-3 py-1 text-[12px] font-medium ring-1 transition-colors", draft.badge === b ? "bg-primary/10 text-primary ring-primary/40" : "text-muted-foreground ring-border hover:bg-muted")}
              >
                {b || "None"}
              </button>
            ))}
          </div>
          <Input
            aria-label="Custom badge text"
            value={badgeCustom ? draft.badge : ""}
            placeholder="Or type your own"
            maxLength={24}
            onChange={(e) => set("badge", e.target.value)}
            className={cn(fieldClass, "mt-2")}
          />
        </fieldset>
        <FormField label="Button text" htmlFor="pb-cta" hint={`Default: “Choose ${draft.name || "plan"}”.`}>
          <Input id="pb-cta" value={draft.ctaLabel} maxLength={30} onChange={(e) => set("ctaLabel", e.target.value)} className={fieldClass} placeholder="Get started" />
        </FormField>
      </div>
    </AdminPanel>
  );
}
