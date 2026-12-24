"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Columns3, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { CategoryRecord } from "@/lib/subscriptions/options";
import { AdminPageHeader, AdminPanel, ErrorBlock } from "@/components/super-admin/ui";
import { useSaData } from "@/components/partners/admin/kit";
import { PlanComparison, type ComparePackage } from "@/components/subscriptions/shared/PlanComparison";
import { PackageIcon, packageTheme } from "@/components/subscriptions/shared/icons";
import type { FeatureRecord, PackageRecord } from "@/components/subscriptions/shared/types";

// Super Admin view of every package side by side, as schools will see it.
export default function ComparePackagesPage() {
  const pkgs = useSaData<PackageRecord[]>("/superadmin/subscriptions/packages");
  const feats = useSaData<FeatureRecord[]>("/superadmin/subscriptions/features");
  const cats = useSaData<CategoryRecord[]>("/superadmin/subscriptions/categories");
  const [picked, setPicked] = useState<string[] | null>(null);

  const all = useMemo(() => pkgs.data ?? [], [pkgs.data]);
  const selected = picked ?? all.filter((p) => p.status === "published").map((p) => p._id);
  const packages: ComparePackage[] = all
    .filter((p) => selected.includes(p._id))
    .map((p) => ({ ...p, monthly: p.monthlyPrice, yearly: p.yearlyPrice }));
  const features = (feats.data ?? []).filter((f) => f.status !== "inactive");
  const error = pkgs.error || feats.error || cats.error;
  const toggle = (id: string) => setPicked(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Compare packages"
        description="What each plan includes, side by side, as schools see it on their Compare plans page."
        icon={Columns3}
        actions={
          <Button variant="outline" nativeButton={false} render={<Link href="/super-admin/subscriptions/packages" />} className="h-10 rounded-xl px-4">
            <ArrowLeft className="h-4 w-4" /> Packages
          </Button>
        }
      />
      {error && !(pkgs.data && feats.data && cats.data) ? (
        <AdminPanel>
          <ErrorBlock message={error} onRetry={() => { pkgs.reload(); feats.reload(); cats.reload(); }} />
        </AdminPanel>
      ) : !pkgs.data || !feats.data || !cats.data ? (
        <Skeleton className="h-[520px] rounded-2xl" />
      ) : (
        <AdminPanel bodyClassName="p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Packages to compare">
            {all.map((p) => {
              const on = selected.includes(p._id);
              const t = packageTheme(p.color);
              return (
                <button
                  key={p._id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(p._id)}
                  className={cn("inline-flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-[12.5px] font-medium ring-1 transition-colors", on ? "bg-primary/10 text-primary ring-primary/40" : "text-muted-foreground ring-border hover:bg-muted")}
                >
                  <span className={cn("flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br text-white", t.gradient)} style={t.style}>
                    <PackageIcon icon={p.icon} image={p.iconImage} className="h-3.5 w-3.5" />
                  </span>
                  {p.name}
                  {p.status !== "published" && <span className="text-[11px] opacity-70">({p.status === "draft" ? "draft" : "disabled"})</span>}
                </button>
              );
            })}
          </div>
          <PlanComparison
            packages={packages}
            features={features}
            categories={cats.data}
            cta={(p) => (
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/super-admin/subscriptions/packages/${p._id}`} />} className="h-8 w-full rounded-lg">
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
            )}
          />
        </AdminPanel>
      )}
    </div>
  );
}
