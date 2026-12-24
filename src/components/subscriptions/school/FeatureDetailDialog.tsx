"use client";

import Link from "next/link";
import { Check, Lock, ShoppingCart } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FeatureIcon, categoryTint } from "@/components/subscriptions/shared/icons";
import { categoryName, formatMoney, type CategoryRecord } from "@/lib/subscriptions/options";
import { cn } from "@/lib/utils";
import type { SchoolFeature } from "./types";
import { cheapestPrice } from "./types";

/** "Learn more" for a catalog feature: what it does, what it needs, and this school's price. */
export function FeatureDetailDialog({
  feature,
  names,
  categories = [],
  onClose,
  storeEnabled,
}: {
  feature: SchoolFeature | null;
  names: Map<string, string>;
  categories?: CategoryRecord[];
  onClose: () => void;
  storeEnabled: boolean;
}) {
  const f = feature;
  const from = f ? cheapestPrice(f) : null;
  return (
    <Dialog open={!!f} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {f && (
          <>
            <DialogHeader>
              <div className="flex items-start gap-3">
                <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", categoryTint(f.category, categories))}>
                  <FeatureIcon name={f.icon} className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <DialogTitle className="text-lg">{f.name}</DialogTitle>
                  <DialogDescription className="mt-0.5">{categoryName(f.category, categories)}</DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <p className="text-sm leading-relaxed text-muted-foreground">{f.description || "No description yet."}</p>
            {f.highlights.length > 0 && (
              <ul className="space-y-2">
                {f.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            )}
            {f.dependencies.length > 0 && (
              <p className="rounded-xl bg-muted/60 px-3 py-2 text-[13px] text-muted-foreground">
                Needs: {f.dependencies.map((d) => names.get(d) ?? d).join(", ")}
              </p>
            )}
            {f.state === "locked" && (
              <div className="flex flex-col gap-3 rounded-2xl border border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Lock className="h-3.5 w-3.5" aria-hidden /> Not in your plan</p>
                  {from ? (
                    <p className="mt-1 text-lg font-bold">
                      {formatMoney(from.amount)} <span className="text-sm font-medium text-muted-foreground">{from.suffix}</span>
                      {f.price.custom && <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 align-middle text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Your price</span>}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm font-medium">Contact us for pricing</p>
                  )}
                </div>
                {storeEnabled && from && (
                  <Button nativeButton={false} render={<Link href={`/dashboard/subscription/store?add=${f.key}`} />} className="rounded-xl">
                    <ShoppingCart className="h-4 w-4" /> Add to plan
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
