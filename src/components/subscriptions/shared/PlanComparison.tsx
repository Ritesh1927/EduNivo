"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Check, Clock, Minus, Search, Star } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { formatMoney, groupByCategory, type CategoryRecord } from "@/lib/subscriptions/options";
import { FeatureIcon, PackageIcon, packageTheme } from "./icons";

export interface ComparePackage {
  _id: string;
  name: string;
  tagline?: string;
  color: string;
  icon?: string;
  iconImage?: string;
  badge?: string;
  isPopular?: boolean;
  highlights?: string[];
  featureKeys: string[];
  /** Prices to show (a school's own price on the school side). */
  monthly: number;
  yearly: number;
  /** List prices, shown struck through when different. */
  listMonthly?: number;
  listYearly?: number;
}

export interface CompareFeature {
  key: string;
  name: string;
  description?: string;
  category: string;
  icon: string;
  status: string;
  isCore?: boolean;
}

/**
 * Side-by-side plan comparison: a card per plan on top, then every feature
 * by category with included / not included per plan. Plans differ only by
 * features, so that's all the matrix shows.
 */
export function PlanComparison({
  packages,
  features,
  categories,
  currentId,
  cta,
}: {
  packages: ComparePackage[];
  features: CompareFeature[];
  categories: Pick<CategoryRecord, "key" | "name" | "sortOrder">[];
  currentId?: string | null;
  cta?: (p: ComparePackage) => ReactNode;
}) {
  const [cycle, setCycle] = useState<"monthly" | "yearly">("yearly");
  const [diffOnly, setDiffOnly] = useState(false);
  const [q, setQ] = useState("");
  const sets = useMemo(() => new Map(packages.map((p) => [p._id, new Set(p.featureKeys)])), [packages]);
  const recommended = packages.find((p) => p.isPopular)?._id;

  const has = (p: ComparePackage, f: CompareFeature) => !!f.isCore || !!sets.get(p._id)?.has(f.key);
  const rows = features.filter((f) => {
    if (q && !`${f.name} ${f.description ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (!diffOnly) return true;
    const n = packages.filter((p) => has(p, f)).length;
    return n > 0 && n < packages.length;
  });
  const groups = groupByCategory(rows, categories);
  const cols = `minmax(170px,1.4fr) repeat(${packages.length}, minmax(112px,1fr))`;

  if (!packages.length) return <p className="py-12 text-center text-[13.5px] text-muted-foreground">No plans to compare yet.</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-muted p-1" role="group" aria-label="Billing">
          {(["monthly", "yearly"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cycle === c}
              onClick={() => setCycle(c)}
              className={cn("rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition", cycle === c ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
            >
              {c === "monthly" ? "Monthly" : "Yearly"}
            </button>
          ))}
        </div>
        <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
          <div className="relative w-full max-w-[240px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search features" aria-label="Search features" className="h-9 rounded-xl pl-9" />
          </div>
          <div className="inline-flex items-center gap-2 text-[13px] font-medium">
            <Switch checked={diffOnly} onCheckedChange={setDiffOnly} aria-label="Show differences only" />
            <span aria-hidden>Differences only</span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl ring-1 ring-border/60">
        <div className="min-w-fit" role="table" aria-label="Plan comparison">
          {/* Plan cards */}
          <div className="grid gap-px bg-border/60" style={{ gridTemplateColumns: cols }} role="row">
            <div className="sticky left-0 z-10 flex items-end bg-card p-4" role="columnheader">
              <p className="text-[12.5px] text-muted-foreground">
                {features.length} features compared. Prices before tax.
              </p>
            </div>
            {packages.map((p) => {
              const t = packageTheme(p.color);
              const price = cycle === "monthly" ? p.monthly : p.yearly;
              const list = cycle === "monthly" ? p.listMonthly : p.listYearly;
              const isCurrent = currentId === p._id;
              const label = isCurrent ? "Current plan" : p.badge || (p._id === recommended ? "Recommended" : "");
              return (
                <div key={p._id} role="columnheader" className={cn("relative flex flex-col bg-card p-4", (isCurrent || p._id === recommended) && "bg-primary/[0.035]")}>
                  {label && (
                    <span className={cn("mb-2 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide", isCurrent ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-primary/10 text-primary")}>
                      {!isCurrent && <Star className="h-3 w-3" />} {label}
                    </span>
                  )}
                  <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white", t.gradient)} style={t.style}>
                    <PackageIcon icon={p.icon} image={p.iconImage} className="h-5 w-5" />
                  </span>
                  <p className="mt-2 font-heading text-[16px] font-bold">{p.name}</p>
                  {p.tagline && <p className="line-clamp-2 text-[12px] text-muted-foreground">{p.tagline}</p>}
                  <p className="mt-2 font-heading text-[20px] leading-tight font-extrabold tabular-nums">
                    {formatMoney(price)}
                    <span className="ml-0.5 text-[11.5px] font-medium text-muted-foreground">/{cycle === "monthly" ? "mo" : "yr"}</span>
                  </p>
                  {list !== undefined && list > price && <p className="text-[11.5px] text-muted-foreground line-through tabular-nums">{formatMoney(list)}</p>}
                  <p className="mt-1 text-[11.5px] text-muted-foreground">{p.featureKeys.length + features.filter((f) => f.isCore && !p.featureKeys.includes(f.key)).length} features</p>
                  {cta && <div className="mt-3">{cta(p)}</div>}
                </div>
              );
            })}
          </div>

          {groups.map((g) => (
            <div key={g.key} role="rowgroup">
              <div className="grid gap-px bg-border/60" style={{ gridTemplateColumns: cols }} role="row">
                <div className="sticky left-0 z-10 bg-muted/70 px-4 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase backdrop-blur" role="rowheader">
                  {g.name}
                </div>
                {packages.map((p) => (
                  <div key={p._id} className="bg-muted/70 px-4 py-2 text-center text-[11px] font-medium text-muted-foreground tabular-nums" role="cell">
                    {g.items.filter((f) => has(p, f)).length}/{g.items.length}
                  </div>
                ))}
              </div>
              {g.items.map((f) => (
                <div key={f.key} className="grid gap-px bg-border/60" style={{ gridTemplateColumns: cols }} role="row">
                  <div className="sticky left-0 z-10 flex items-center gap-2.5 bg-card px-4 py-2.5" role="rowheader" title={f.description}>
                    <FeatureIcon name={f.icon} className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium">{f.name}</span>
                      {f.status === "coming_soon" && (
                        <span className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground">
                          <Clock className="h-3 w-3" /> Coming soon
                        </span>
                      )}
                    </span>
                  </div>
                  {packages.map((p) => {
                    const on = has(p, f);
                    return (
                      <div key={p._id} className={cn("flex items-center justify-center bg-card py-2.5", (currentId === p._id || p._id === recommended) && "bg-primary/[0.035]")} role="cell">
                        {on ? (
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white" aria-label="Included">
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          </span>
                        ) : (
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-muted-foreground/60" aria-label="Not included">
                            <Minus className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
          {groups.length === 0 && <p className="bg-card py-10 text-center text-[13px] text-muted-foreground">{diffOnly ? "These plans include the same features." : "No features match."}</p>}
        </div>
      </div>
    </div>
  );
}
