"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Lock, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { UserRole } from "@/contexts/AuthContext";
import { useModuleAccess } from "@/lib/subscriptions/client";
import { MODULE_ROUTES, moduleForPath } from "@/lib/subscriptions/options";

/**
 * Shows a locked screen in place of a dashboard module the school's
 * subscription doesn't include. Only ever does anything when the Super
 * Admin has turned on "Enforce feature access" and the school is on a
 * package in the subscription module -- otherwise useModuleAccess returns
 * null and the page renders exactly as before.
 */
export function FeatureGate({ role, children }: { role: UserRole; children: ReactNode }) {
  const pathname = usePathname();
  const modules = useModuleAccess(role === "schooladmin" || role === "teacher" || role === "parent");
  const key = moduleForPath(pathname);
  if (!modules || !key || modules.includes(key)) return <>{children}</>;

  const label = MODULE_ROUTES[key]?.label ?? "This module";
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="card-premium w-full max-w-md rounded-3xl border border-border/60 bg-card p-8 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/10 text-3xl" aria-hidden>
          🔒
        </span>
        <h1 className="mt-5 text-xl font-bold">{label} isn&apos;t in your plan</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {role === "schooladmin"
            ? "Add it to your subscription from the Add-on Store and it unlocks right after payment."
            : "Ask your school admin to add this module to the school's subscription."}
        </p>
        {role === "schooladmin" && (
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button nativeButton={false} render={<Link href="/dashboard/subscription/store" />} className="h-10 rounded-xl">
              <ShoppingCart className="h-4 w-4" /> Add to plan
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/subscription" />} className="h-10 rounded-xl">
              <Lock className="h-4 w-4" /> View my plan
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
