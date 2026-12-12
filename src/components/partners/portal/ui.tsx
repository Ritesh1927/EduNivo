"use client";

import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Partner Portal design kit: one card style, one stat tile, one wallet
// surface, used by every portal page so it reads as a single product.

type IconType = ComponentType<{ className?: string }>;

/** Base surface: white card, hairline ring, soft indigo shadow. */
export const PORTAL_CARD =
  "rounded-3xl bg-card ring-1 ring-border/70 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-28px_rgba(55,48,163,0.35)]";

/** Deep indigo "premium" surface used for wallet / money cards. */
export const WALLET_SURFACE =
  "relative overflow-hidden rounded-3xl bg-[radial-gradient(120%_120%_at_0%_0%,#4f46e5_0%,#312e81_45%,#1e1b4b_100%)] text-white shadow-[0_24px_48px_-24px_rgba(49,46,129,0.75)]";

/** Faint dot grid + glow layered on dark surfaces. */
export function SurfaceTexture() {
  return (
    <>
      <div className="pointer-events-none absolute inset-0 opacity-[0.18] [background-image:radial-gradient(rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(115deg,transparent_35%,black)]" aria-hidden />
      <div className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-[#8d61f5]/40 blur-3xl" aria-hidden />
    </>
  );
}

export function PortalPanel({
  title, description, icon: Icon, actions, children, className, bodyClassName,
}: {
  title?: string;
  description?: string;
  icon?: IconType;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn(PORTAL_CARD, "min-w-0 overflow-hidden", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {Icon && (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-primary ring-1 ring-primary/10">
                <Icon className="h-[18px] w-[18px]" />
              </span>
            )}
            <div className="min-w-0">
              {title && <h2 className="truncate font-heading text-[15.5px] font-bold text-foreground">{title}</h2>}
              {description && <p className="truncate text-[12.5px] text-muted-foreground">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn("p-5 sm:p-6", bodyClassName)}>{children}</div>
    </section>
  );
}

const TONES = {
  indigo: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300",
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
  sky: "bg-sky-500/10 text-sky-600 dark:text-sky-300",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  amber: "bg-amber-500/12 text-amber-600 dark:text-amber-300",
  rose: "bg-rose-500/10 text-rose-600 dark:text-rose-300",
} as const;

/** Compact stat: icon chip, label, big number, one-line hint. */
export function StatTile({
  label, value, hint, icon: Icon, tone = "indigo", loading, href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: IconType;
  tone?: keyof typeof TONES;
  loading?: boolean;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", TONES[tone])}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
        {href && <ArrowUpRight className="h-4 w-4 text-muted-foreground/50 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />}
      </div>
      <p className="mt-3.5 text-[12.5px] font-medium text-muted-foreground">{label}</p>
      {loading ? <Skeleton className="mt-1.5 h-7 w-20" /> : <p className="mt-0.5 font-heading text-[24px] leading-tight font-extrabold tracking-tight text-foreground tabular-nums">{value}</p>}
      {hint && <p className="mt-1 truncate text-[11.5px] text-muted-foreground">{hint}</p>}
    </>
  );
  const cls = cn(PORTAL_CARD, "group block min-w-0 p-4 transition-all duration-200 sm:p-5", href && "hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-24px_rgba(55,48,163,0.45)] focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none");
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function PageHeading({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-heading text-[24px] font-extrabold tracking-tight text-foreground sm:text-[28px]">{title}</h1>
        {description && <p className="mt-0.5 text-[13.5px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "P";
}

export const inr = (n: number) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
