"use client";

import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { AdminPanel } from "@/components/super-admin/ui";
import { FilterTabs } from "@/components/partners/admin/kit";
import { fmtNumber, fmtPct } from "@/components/super-admin/visitors/format";

// A ranked "top N" list for the Visitors page (pages, sources, places,
// devices, schools): name, one bar per row in the brand hue, and the figure.
// Bars share a baseline and scale to the largest row; the percentage is the
// row's share of the tab's total. No status colours: a big share isn't a
// warning, unlike the console's usage Meter.

export interface BreakdownRow {
  key: string;
  label: ReactNode;
  /** Plain text for the row's title tooltip (long paths get truncated). */
  title?: string;
  sub?: ReactNode;
  icon?: LucideIcon;
  value: number;
}

export interface BreakdownTab {
  id: string;
  label: string;
  rows: BreakdownRow[];
  /** What the number counts, e.g. "visits" or "views". */
  unit: string;
  /** Total the percentages are shares of; omit to show no percentage. */
  total?: number;
  empty?: string;
}

export function BreakdownPanel({
  title, icon, tabs, loading, refreshing, className,
}: {
  title: string;
  icon: LucideIcon;
  tabs: BreakdownTab[];
  loading?: boolean;
  /** New data is on its way: keep showing the old, dimmed (no skeleton flash). */
  refreshing?: boolean;
  className?: string;
}) {
  const [tabId, setTabId] = useState(tabs[0]?.id ?? "");
  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  const max = Math.max(1, ...tab.rows.map((r) => r.value));

  return (
    <AdminPanel
      title={title}
      icon={icon}
      className={className}
      bodyClassName="p-0"
      wrapActions
      actions={tabs.length > 1 ? <FilterTabs label={`${title}: show`} value={tab.id} onChange={setTabId} options={tabs.map((t) => ({ value: t.id, label: t.label }))} /> : undefined}
    >
      {loading ? (
        <div className="space-y-3 px-5 py-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full rounded-lg" />
          ))}
        </div>
      ) : tab.rows.length === 0 ? (
        <p className="px-5 py-12 text-center text-[13px] text-muted-foreground">{tab.empty ?? "Nothing in this period yet."}</p>
      ) : (
        <ol className={cn("divide-y divide-border/50 transition-opacity", refreshing && "opacity-60")} aria-label={`${title}: ${tab.label}`}>
          {tab.rows.map((r) => {
            const Icon = r.icon;
            return (
              <li key={r.key} className="px-5 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    {Icon && <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
                    <span className="truncate text-[13px] font-medium text-foreground" title={r.title}>
                      {r.label}
                    </span>
                    {r.sub && <span className="hidden truncate text-[12px] text-muted-foreground sm:inline">{r.sub}</span>}
                  </div>
                  <span className="shrink-0 text-[13px] font-semibold text-foreground tabular-nums">
                    {fmtNumber(r.value)}
                    <span className="sr-only"> {tab.unit}</span>
                    {tab.total ? <span className="ml-1.5 text-[11.5px] font-medium text-muted-foreground">{fmtPct(r.value / tab.total)}</span> : null}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-primary/10" aria-hidden>
                  <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </AdminPanel>
  );
}
