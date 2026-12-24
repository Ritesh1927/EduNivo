"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, Crown, LayoutGrid, Lock, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { UserRole } from "@/contexts/AuthContext";
import { followsSubscription, lockedPageFor, useSubscriptionAccess } from "@/lib/subscriptions/client";
import { FEATURE_LOCKED_HEADER, UPGRADE_REQUIRED_EVENT } from "@/lib/subscriptions/options";

/**
 * Shows an "Upgrade required" screen in place of a dashboard page the
 * school's plan doesn't include, and a prompt when an action is blocked by
 * the server for the same reason. Which pages are locked comes from the
 * catalog (each feature lists the pages it unlocks), so new modules need no
 * code here. Only ever does anything when the Super Admin has turned on
 * "Enforce feature access" and the school is on a package -- otherwise the
 * access hook returns null and the page renders exactly as before.
 */
export function FeatureGate({ role, children }: { role: UserRole; children: ReactNode }) {
  const pathname = usePathname();
  const enabled = followsSubscription(role);
  const access = useSubscriptionAccess(enabled);
  const lock = lockedPageFor(pathname, access);
  return (
    <>
      {lock ? <UpgradeRequired featureName={lock.featureName} role={role} /> : children}
      {enabled && <UpgradePrompt role={role} />}
    </>
  );
}

function UpgradeActions({ role, onNavigate }: { role: UserRole; onNavigate?: () => void }) {
  if (role !== "schooladmin") return null;
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
      <Button nativeButton={false} render={<Link href="/dashboard/subscription/plans" onClick={onNavigate} />} className="h-10 rounded-xl">
        <Crown className="h-4 w-4" /> Compare plans
      </Button>
      <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/subscription/store" onClick={onNavigate} />} className="h-10 rounded-xl">
        <ShoppingCart className="h-4 w-4" /> Add-on Store
      </Button>
    </div>
  );
}

function UpgradeRequired({ featureName, role }: { featureName: string; role: UserRole }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="card-premium relative w-full max-w-lg overflow-hidden rounded-3xl border border-border/60 bg-card p-8 text-center">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-primary/10 to-transparent" aria-hidden />
        <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-primary to-violet-500 text-white shadow-lg shadow-primary/25">
          <Lock className="h-7 w-7" />
        </span>
        <p className="relative mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-primary">Upgrade required</p>
        <h1 className="relative mt-1.5 text-xl font-bold">{featureName} isn&apos;t in your plan</h1>
        <p className="relative mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {role === "schooladmin"
            ? "Move to a plan that includes it, or add it on its own from the Add-on Store. It unlocks as soon as it's active."
            : "Ask your school admin to add this to the school's plan."}
        </p>
        <div className="relative mt-6">
          <UpgradeActions role={role} />
        </div>
        {role === "schooladmin" && (
          <Link href="/dashboard/subscription" className="relative mt-4 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
            <LayoutGrid className="h-3.5 w-3.5" /> View my current plan
          </Link>
        )}
      </div>
    </div>
  );
}

// ---- Server-side block prompt ------------------------------------------------

let patched = false;

/**
 * Watches the app's own API calls for the "feature locked" response that
 * src/proxy.ts sends, and raises UPGRADE_REQUIRED_EVENT. Only for actions
 * (POST/PUT/PATCH/DELETE): a blocked background read on an open page is
 * already handled by the page gate and shouldn't pop a dialog.
 */
function watchFetch() {
  if (patched || typeof window === "undefined") return;
  patched = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await original(input, init);
    try {
      const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
      if (res.status === 403 && method !== "GET" && method !== "HEAD" && res.headers.get(FEATURE_LOCKED_HEADER)) {
        const body = await res.clone().json().catch(() => ({}));
        window.dispatchEvent(new CustomEvent(UPGRADE_REQUIRED_EVENT, { detail: { feature: res.headers.get(FEATURE_LOCKED_HEADER), message: body?.message } }));
      }
    } catch {
      /* never interfere with the caller */
    }
    return res;
  };
}

function UpgradePrompt({ role }: { role: UserRole }) {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    watchFetch();
    const on = (e: Event) => setMessage((e as CustomEvent<{ message?: string }>).detail?.message || "This feature isn't included in your school's plan.");
    window.addEventListener(UPGRADE_REQUIRED_EVENT, on);
    return () => window.removeEventListener(UPGRADE_REQUIRED_EVENT, on);
  }, []);
  return (
    <Dialog open={!!message} onOpenChange={(o) => !o && setMessage(null)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <span className="mb-1 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-violet-500 text-white">
            <ArrowUpRight className="h-5 w-5" />
          </span>
          <DialogTitle>Upgrade required</DialogTitle>
          <DialogDescription>
            {(message || "").replace(/^Upgrade required:\s*/i, "")}{" "}
            {role === "schooladmin" ? "Upgrade your plan or add it from the Add-on Store to use it." : "Ask your school admin to add it to the plan."}
          </DialogDescription>
        </DialogHeader>
        {role === "schooladmin" && (
          <DialogFooter>
            <UpgradeActions role={role} onNavigate={() => setMessage(null)} />
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
