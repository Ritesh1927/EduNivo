"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Copy, Loader2, MoreHorizontal, Package, Pencil, Plus, Rocket, Star, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { packageTheme } from "@/components/subscriptions/shared/icons";
import { PackageStatus } from "@/components/subscriptions/shared/status";
import type { PackageRecord } from "@/components/subscriptions/shared/types";

type Tab = "all" | "published" | "draft" | "archived";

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
  const rows = all.filter((p) => tab === "all" || p.status === tab);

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

  const act = async (p: PackageRecord, action: "clone" | "publish" | "draft" | "archive" | "restore" | "delete") => {
    setBusy(p._id + action);
    try {
      let res;
      if (action === "clone") res = await saRequest(`/superadmin/subscriptions/packages/${p._id}/clone`, { method: "POST" });
      else if (action === "delete") res = await saRequest(`/superadmin/subscriptions/packages/${p._id}`, { method: "DELETE" });
      else {
        const status = action === "publish" ? "published" : action === "archive" ? "archived" : "draft";
        res = await saRequest(`/superadmin/subscriptions/packages/${p._id}`, { method: "PATCH", body: { status } });
      }
      toast.success(res.message || "Done.");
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
        description="Package templates built from the Feature Catalog. Each school can still get its own negotiated price."
        icon={Package}
        actions={
          <Button className={cn("h-10 px-4", PRIMARY_CTA)} onClick={() => { setName(""); setNameError(""); setCreating(true); }}>
            <Plus className="h-4 w-4" /> New package
          </Button>
        }
      />

      <FilterTabs
        label="Package status"
        value={tab}
        onChange={setTab}
        options={[
          { value: "all", label: "All", count: all.length },
          { value: "published", label: "Published", count: all.filter((p) => p.status === "published").length },
          { value: "draft", label: "Drafts", count: all.filter((p) => p.status === "draft").length },
          { value: "archived", label: "Archived", count: all.filter((p) => p.status === "archived").length },
        ]}
      />

      {error && !data ? (
        <AdminPanel><ErrorBlock message={error} onRetry={reload} /></AdminPanel>
      ) : loading && !data ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}</div>
      ) : rows.length === 0 ? (
        <AdminPanel><EmptyBlock icon={Package} title="No packages here" description="Create a package and add features from the catalog." /></AdminPanel>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => {
            const t = packageTheme(p.color);
            return (
              <article key={p._id} className={cn(SURFACE, "flex flex-col overflow-hidden", p.status === "archived" && "opacity-70")}>
                <div className={cn("relative bg-gradient-to-br px-5 pt-5 pb-6 text-white", t.gradient)}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-heading text-[20px] font-extrabold tracking-tight">
                        {p.name}
                        {p.isPopular && <Star className="h-4 w-4 fill-white" aria-label="Most popular" />}
                      </p>
                      <p className="truncate text-[13px] text-white/80">{p.tagline || "No tagline"}</p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 rounded-lg text-white hover:bg-white/15 hover:text-white" aria-label={`Actions for ${p.name}`} />}>
                        {busy.startsWith(p._id) ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48 rounded-xl">
                        <DropdownMenuGroup>
                          <DropdownMenuItem onClick={() => router.push(`/super-admin/subscriptions/packages/${p._id}`)}><Pencil /> Edit in builder</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => act(p, "clone")}><Copy /> Clone</DropdownMenuItem>
                          {p.status === "draft" && <DropdownMenuItem onClick={() => act(p, "publish")}><Rocket /> Publish</DropdownMenuItem>}
                          {p.status === "published" && <DropdownMenuItem onClick={() => act(p, "draft")}><Pencil /> Move to drafts</DropdownMenuItem>}
                          {p.status !== "archived" ? (
                            <DropdownMenuItem onClick={() => act(p, "archive")}><Archive /> Archive</DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => act(p, "restore")}><ArchiveRestore /> Restore as draft</DropdownMenuItem>
                          )}
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => setDeleting(p)}><Trash2 /> Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
                  <p className="mt-3 line-clamp-3 flex-1 text-[13px] text-muted-foreground">{p.description || "No description yet."}</p>
                  <Link href={`/super-admin/subscriptions/packages/${p._id}`} className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-xl text-[13.5px] font-semibold ring-1 ring-border transition-colors hover:bg-muted">
                    <Pencil className="h-4 w-4" /> Open builder
                  </Link>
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
        description="This can't be undone. A package that any school is on can't be deleted; archive it instead."
        confirmLabel="Delete package"
        loading={!!busy}
        onConfirm={() => deleting && act(deleting, "delete")}
      />
    </div>
  );
}
