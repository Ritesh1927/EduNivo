"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Columns3, Copy, EyeOff, GripVertical, Loader2, MoreHorizontal, Package, Pencil, Plus, Power, Rocket, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { formatMoney } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, EmptyBlock, ErrorBlock, PRIMARY_CTA, SURFACE } from "@/components/super-admin/ui";
import { FilterTabs, useSaData } from "@/components/partners/admin/kit";
import { FormField, fieldClass } from "@/components/partners/admin/forms";
import { PackageIcon, packageTheme } from "@/components/subscriptions/shared/icons";
import { PackageStatus } from "@/components/subscriptions/shared/status";
import { useDragOrder } from "@/components/subscriptions/admin/useDragOrder";
import type { PackageRecord } from "@/components/subscriptions/shared/types";

type Tab = "all" | "published" | "draft" | "archived";
type Action = "clone" | "publish" | "draft" | "archive" | "delete";

export default function PackagesPage() {
  const router = useRouter();
  const { data, error, loading, reload } = useSaData<PackageRecord[]>("/superadmin/subscriptions/packages");
  const [tab, setTab] = useState<Tab>("all");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<PackageRecord | null>(null);
  const [busy, setBusy] = useState("");

  const all = data ?? [];
  const order = useDragOrder(all, (p) => p._id, async (ids) => {
    try {
      await saRequest("/superadmin/subscriptions/packages/reorder", { method: "PUT", body: { ids } });
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save the order.");
    }
  });
  const rows = order.ordered.filter((p) => tab === "all" || p.status === tab);
  const reorderable = tab === "all" && all.length > 1;

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setNameError("Enter a package name.");
    setSaving(true);
    try {
      const res = await saRequest("/superadmin/subscriptions/packages", { method: "POST", body: { name: name.trim(), monthlyPrice: 0, yearlyPrice: 0, featureKeys: [], status: "draft" } });
      toast.success("Draft created. Add features to build it.");
      router.push(`/super-admin/subscriptions/packages/${res.data._id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create.");
      setSaving(false);
    }
  };

  const act = async (p: PackageRecord, action: Action) => {
    setBusy(p._id + action);
    try {
      let res;
      if (action === "clone") res = await saRequest(`/superadmin/subscriptions/packages/${p._id}/clone`, { method: "POST" });
      else if (action === "delete") res = await saRequest(`/superadmin/subscriptions/packages/${p._id}`, { method: "DELETE" });
      else {
        const status = action === "publish" ? "published" : action === "archive" ? "archived" : "draft";
        res = await saRequest(`/superadmin/subscriptions/packages/${p._id}`, { method: "PATCH", body: { status } });
      }
      toast.success(action === "clone" ? "Duplicated as a draft." : action === "publish" ? `${p.name} enabled.` : action === "archive" ? `${p.name} disabled.` : res.message || "Done.");
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Packages"
        description="Plans built from the Feature Catalog and told apart only by their features. Drag cards to set the order schools see."
        icon={Package}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" nativeButton={false} render={<Link href="/super-admin/subscriptions/packages/compare" />} className="h-10 rounded-xl px-4">
              <Columns3 className="h-4 w-4" /> Compare
            </Button>
            <Button className={cn("h-10 px-4", PRIMARY_CTA)} onClick={() => { setName(""); setNameError(""); setCreating(true); }}>
              <Plus className="h-4 w-4" /> New package
            </Button>
          </div>
        }
      />

      <FilterTabs
        label="Package status"
        value={tab}
        onChange={setTab}
        options={[
          { value: "all", label: "All", count: all.length },
          { value: "published", label: "Enabled", count: all.filter((p) => p.status === "published").length },
          { value: "draft", label: "Drafts", count: all.filter((p) => p.status === "draft").length },
          { value: "archived", label: "Disabled", count: all.filter((p) => p.status === "archived").length },
        ]}
      />

      {error && !data ? (
        <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel>
      ) : loading && !data ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}</div>
      ) : rows.length === 0 ? (
        <AdminPanel><EmptyBlock icon={Package} title="No packages here" description="Create a package and add features from the catalog." /></AdminPanel>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => {
            const t = packageTheme(p.color);
            const working = busy.startsWith(p._id);
            return (
              <article
                key={p._id}
                {...(reorderable ? order.rowProps(p._id) : {})}
                className={cn(SURFACE, "flex flex-col overflow-hidden transition data-[dragging]:scale-[0.98] data-[dragging]:opacity-60", p.status === "archived" && "opacity-70")}
              >
                <div className={cn("relative bg-gradient-to-br px-5 pt-5 pb-6 text-white", t.gradient)} style={t.style}>
                  {p.badge && <span className="absolute top-0 left-5 -translate-y-0 rounded-b-lg bg-white/95 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-slate-900 shadow-sm">{p.badge}</span>}
                  <div className={cn("flex items-start justify-between gap-3", p.badge && "pt-4")}>
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                        <PackageIcon icon={p.icon} image={p.iconImage} className="h-6 w-6" />
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-heading text-[20px] font-extrabold tracking-tight">
                          <span className="truncate">{p.name}</span>
                          {p.visibility === "private" && <EyeOff className="h-4 w-4 shrink-0 opacity-80" aria-label="Private" />}
                        </p>
                        <p className="truncate text-[13px] text-white/80">{p.tagline || "No tagline"}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center">
                      {reorderable && <GripVertical className="hidden h-4 w-4 cursor-grab text-white/60 sm:block" aria-hidden />}
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-white hover:bg-white/15 hover:text-white" aria-label={`Actions for ${p.name}`} />}>
                          {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 rounded-xl">
                          <DropdownMenuGroup>
                            <DropdownMenuItem onClick={() => router.push(`/super-admin/subscriptions/packages/${p._id}`)}><Pencil /> Edit in builder</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => act(p, "clone")}><Copy /> Duplicate</DropdownMenuItem>
                            {p.status !== "published" && <DropdownMenuItem onClick={() => act(p, "publish")}><Rocket /> Enable</DropdownMenuItem>}
                            {p.status === "published" && <DropdownMenuItem onClick={() => act(p, "archive")}><Power /> Disable</DropdownMenuItem>}
                            {p.status !== "draft" && <DropdownMenuItem onClick={() => act(p, "draft")}><Pencil /> Move to drafts</DropdownMenuItem>}
                          </DropdownMenuGroup>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(p)}><Trash2 /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  <p className="mt-4 font-heading text-[28px] leading-none font-extrabold tabular-nums">
                    {formatMoney(p.monthlyPrice)}
                    <span className="ml-1 text-[13px] font-medium text-white/75">/month</span>
                  </p>
                  <p className="mt-1 text-[12.5px] text-white/80">{formatMoney(p.yearlyPrice)} billed yearly</p>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <PackageStatus status={p.status} />
                    <span className="inline-flex items-center gap-1 text-[12px] text-muted-foreground"><Users className="h-3.5 w-3.5" /> {p.schools ?? 0} school{p.schools === 1 ? "" : "s"}</span>
                    <span className="text-[12px] text-muted-foreground">· {p.featureKeys.length} features</span>
                  </div>
                  {p.highlights?.length ? (
                    <ul className="mt-3 flex-1 space-y-1 text-[13px] text-muted-foreground">
                      {p.highlights.slice(0, 3).map((h) => <li key={h} className="truncate">• {h}</li>)}
                    </ul>
                  ) : (
                    <p className="mt-3 line-clamp-3 flex-1 text-[13px] text-muted-foreground">{p.description || "No description yet."}</p>
                  )}
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2 ring-1 ring-border/60">
                    <label htmlFor={`pk-on-${p._id}`} className="text-[13px] font-medium">
                      {p.status === "published" ? "Enabled" : p.status === "draft" ? "Draft (not offered)" : "Disabled"}
                    </label>
                    <Switch id={`pk-on-${p._id}`} checked={p.status === "published"} disabled={working} onCheckedChange={(v) => act(p, v ? "publish" : "archive")} aria-label={`${p.name} enabled`} />
                  </div>
                  <div className="mt-3 flex gap-2">
                    {reorderable && (
                      <>
                        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0 rounded-xl" aria-label={`Move ${p.name} earlier`} disabled={order.isFirst(p._id)} onClick={() => order.move(p._id, -1)}>
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0 rounded-xl" aria-label={`Move ${p.name} later`} disabled={order.isLast(p._id)} onClick={() => order.move(p._id, 1)}>
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                    <Link href={`/super-admin/subscriptions/packages/${p._id}`} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-[13.5px] font-semibold ring-1 ring-border transition-colors hover:bg-muted">
                      <Pencil className="h-4 w-4" /> Open builder
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={creating} onOpenChange={(o) => !saving && setCreating(o)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogTitle className="font-heading text-[18px] font-bold">New package</DialogTitle>
          <DialogDescription>It starts as a draft. You&apos;ll add features and prices in the builder.</DialogDescription>
          <form onSubmit={create} noValidate className="mt-2 space-y-4">
            <FormField label="Package name" htmlFor="pk-name" error={nameError}>
              <Input id="pk-name" value={name} autoFocus maxLength={40} aria-invalid={!!nameError} onChange={(e) => { setName(e.target.value); setNameError(""); }} className={fieldClass} placeholder="e.g. Standard Plus" />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => setCreating(false)} disabled={saving}>Cancel</Button>
              <Button type="submit" className={cn("h-10 px-5", PRIMARY_CTA)} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create & open builder
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="This can't be undone. A package that any school is on can't be deleted; disable it instead."
        confirmLabel="Delete package"
        loading={!!busy}
        onConfirm={() => deleting && act(deleting, "delete")}
      />
    </div>
  );
}
