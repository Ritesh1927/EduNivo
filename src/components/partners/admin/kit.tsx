"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { StatusPill, type StatusTone } from "@/components/super-admin/ui";

// Building blocks shared by the Partner Management pages. Everything is
// composed from the existing Super Admin design system (ui.tsx), so the
// module looks native to the console in light and dark mode.

/** GET helper used by the hooks: saRequest (Super Admin) or partnerRequest (Partner Portal). */
type Requester = <R>(path: string) => Promise<R>;

export interface Pagination {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

/**
 * Server-paginated list. Re-fetches when `query` changes; `reload()` keeps
 * the current page. Loading is derived (no synchronous setState in effects).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each page types the rows it reads
export function usePagedList<T, X = Record<string, any>>(path: string, query: Record<string, string | number | undefined>, request: Requester = saRequest) {
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])).toString();
  const key = `${path}?${qs}`;
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{ key: string; rows: T[]; pagination: Pagination | null; extra: X; error: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    request<{ data: T[]; pagination?: Pagination } & X>(key)
      .then((json) => {
        if (!cancelled) setResult({ key: `${key}#${nonce}`, rows: json.data ?? [], pagination: json.pagination ?? null, extra: json, error: "" });
      })
      .catch((err) => {
        if (!cancelled) setResult({ key: `${key}#${nonce}`, rows: [], pagination: null, extra: {} as X, error: err instanceof Error ? err.message : "Failed to load." });
      });
    return () => {
      cancelled = true;
    };
  }, [key, nonce, request]);

  const current = result?.key === `${key}#${nonce}` ? result : null;
  return {
    rows: current?.rows ?? result?.rows ?? [],
    pagination: current?.pagination ?? result?.pagination ?? null,
    extra: (current?.extra ?? result?.extra ?? {}) as X,
    error: current?.error ?? "",
    loading: !current,
    firstLoad: !result,
    reload: useCallback(() => setNonce((n) => n + 1), []),
  };
}

/** One-off GET with the same derived-loading pattern. */
export function useSaData<T>(path: string | null, request: Requester = saRequest) {
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<{ key: string; data: T | null; error: string } | null>(null);
  const key = path ? `${path}#${nonce}` : null;
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    request<{ data: T }>(path)
      .then((json) => !cancelled && setResult({ key: `${path}#${nonce}`, data: json.data, error: "" }))
      .catch((err) => !cancelled && setResult({ key: `${path}#${nonce}`, data: null, error: err instanceof Error ? err.message : "Failed to load." }));
    return () => {
      cancelled = true;
    };
  }, [path, nonce, request]);
  const current = result?.key === key ? result : null;
  return { data: current?.data ?? result?.data ?? null, error: current?.error ?? "", loading: !current, reload: useCallback(() => setNonce((n) => n + 1), []) };
}

export function PaginationBar({ pagination, onPage }: { pagination: Pagination | null; onPage: (page: number) => void }) {
  if (!pagination || pagination.total === 0) return null;
  const from = (pagination.page - 1) * pagination.limit + 1;
  const to = Math.min(pagination.total, pagination.page * pagination.limit);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border/60 px-5 py-3 text-[12.5px] text-muted-foreground">
      <span>
        <span className="font-semibold text-foreground tabular-nums">{from}–{to}</span> of <span className="tabular-nums">{pagination.total}</span>
      </span>
      <div className="flex items-center gap-1.5">
        <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="min-w-14 text-center tabular-nums">
          {pagination.page} / {pagination.pages}
        </span>
        <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" disabled={pagination.page >= pagination.pages} onClick={() => onPage(pagination.page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/** Segmented filter tabs with optional counts (scrolls sideways on phones). */
export function FilterTabs<V extends string>({ value, onChange, options, label }: { value: V; onChange: (v: V) => void; options: { value: V; label: string; count?: number }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-muted/70 p-1 ring-1 ring-border/60">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap transition-all",
              active ? "bg-card text-foreground shadow-sm ring-1 ring-border/60" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
            {o.count !== undefined && <span className={cn("rounded-full px-1.5 text-[10.5px] tabular-nums", active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Debounced search box (300 ms). */
export function SearchBox({ onSearch, placeholder, className }: { onSearch: (q: string) => void; placeholder: string; className?: string }) {
  const [text, setText] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const update = (v: string) => {
    setText(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onSearch(v.trim()), 300);
  };
  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={text} onChange={(e) => update(e.target.value)} placeholder={placeholder} className="h-10 rounded-xl pr-8 pl-9" aria-label={placeholder} />
      {text && (
        <button type="button" onClick={() => update("")} className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 border-b border-border/60 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">{children}</div>;
}

// ---- Status pills -------------------------------------------------------------------

const PARTNER_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  pending: { label: "Pending", tone: "warning" },
  info_requested: { label: "Info requested", tone: "info" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  paid: { label: "Paid", tone: "progress" },
  active: { label: "Active", tone: "success" },
  inactive: { label: "Inactive", tone: "neutral" },
  disabled: { label: "Disabled", tone: "neutral" },
  expired: { label: "Expired", tone: "danger" },
  exhausted: { label: "Limit reached", tone: "warning" },
  running: { label: "Running", tone: "success" },
  upcoming: { label: "Upcoming", tone: "info" },
  ended: { label: "Ended", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
  new: { label: "New", tone: "info" },
  converted: { label: "Converted", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export function PartnerStatus({ status, className }: { status: string; className?: string }) {
  const s = PARTNER_STATUS[status] ?? { label: status, tone: "neutral" as const };
  return <StatusPill tone={s.tone} label={s.label} className={className} />;
}

export function campaignState(c: { startDate: string; endDate: string; isArchived?: boolean }): "running" | "upcoming" | "ended" | "archived" {
  if (c.isArchived) return "archived";
  const now = Date.now();
  if (new Date(c.startDate).getTime() > now) return "upcoming";
  if (new Date(c.endDate).getTime() < now) return "ended";
  return "running";
}

export const PLATFORM_LABELS: Record<string, string> = { instagram: "Instagram", youtube: "YouTube", facebook: "Facebook", linkedin: "LinkedIn", website: "Website / Blog", other: "Other" };

export function amountLabel(type: "flat" | "percentage", value: number): string {
  return type === "percentage" ? `${value}%` : `₹${Number(value).toLocaleString("en-IN")}`;
}

export function compactNumber(n: number): string {
  return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n || 0);
}

export function initials(name: string): string {
  return name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

/** Small "label: value" stack used in detail panels. */
export function Detail({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[11.5px] font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-[13.5px] font-semibold text-foreground">{children || "—"}</dd>
    </div>
  );
}
