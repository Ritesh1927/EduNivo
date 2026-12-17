"use client";

import { cn } from "@/lib/utils";

// Ranked horizontal bars in plain HTML: one hue (magnitude), the value
// printed in text ink beside each bar, hover title for the exact figure.

export function BarList({ rows, format = (v) => v.toLocaleString("en-IN"), empty = "No data yet.", className }: { rows: { label: string; value: number; hint?: string }[]; format?: (v: number) => string; empty?: string; className?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="py-8 text-center text-[13px] text-muted-foreground">{empty}</p>;
  return (
    <ul className={cn("space-y-3", className)}>
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${format(r.value)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate font-medium text-foreground">{r.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {format(r.value)}
              {r.hint && <span className="ml-1.5 text-[11.5px]">{r.hint}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
