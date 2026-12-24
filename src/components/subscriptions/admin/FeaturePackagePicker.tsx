"use client";

import { useEffect, useState } from "react";
import { Check, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { saRequest } from "@/lib/superAdminApi";
import { formatMoney } from "@/lib/subscriptions/options";
import { PackageIcon, packageTheme } from "@/components/subscriptions/shared/icons";
import type { PackageRecord } from "@/components/subscriptions/shared/types";

export interface FeaturePackageChoice {
  packageId: string;
  name: string;
  billingCycle: "monthly" | "yearly";
  price: number;
}

/**
 * Optional "Feature package" choice when registering a school. Purely
 * additive: with nothing picked, registration works exactly as before.
 * Loads the enabled packages itself; if that fails it simply hides.
 */
export function FeaturePackagePicker({ value, onChange }: { value: FeaturePackageChoice | null; onChange: (v: FeaturePackageChoice | null) => void }) {
  const [packages, setPackages] = useState<PackageRecord[] | null>(null);
  useEffect(() => {
    let alive = true;
    saRequest<{ data: PackageRecord[] }>("/superadmin/subscriptions/packages")
      .then((j) => alive && setPackages(j.data.filter((p) => p.status === "published")))
      .catch(() => alive && setPackages([]));
    return () => {
      alive = false;
    };
  }, []);
  if (!packages?.length) return null;

  const cycle = value?.billingCycle ?? "yearly";
  const pick = (p: PackageRecord | null, c = cycle) =>
    onChange(p ? { packageId: p._id, name: p.name, billingCycle: c, price: c === "monthly" ? p.monthlyPrice : p.yearlyPrice } : null);

  return (
    <fieldset className="space-y-2 sm:col-span-2">
      <legend className="flex items-center gap-1.5 text-[13px] font-medium">
        <Layers className="h-4 w-4 text-primary" /> Feature package <span className="font-normal text-muted-foreground">(optional)</span>
      </legend>
      <p className="text-[11.5px] text-muted-foreground">Decides which modules the school can use. You can change it, or the price, any time from Subscriptions.</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Feature package">
        <button
          type="button"
          role="radio"
          aria-checked={!value}
          onClick={() => pick(null)}
          className={cn("rounded-xl px-3 py-2 text-[12.5px] font-medium ring-1 transition", !value ? "bg-primary/[0.06] ring-2 ring-primary" : "ring-border hover:bg-muted")}
        >
          Not now
        </button>
        {packages.map((p) => {
          const on = value?.packageId === p._id;
          const t = packageTheme(p.color);
          return (
            <button
              key={p._id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(p)}
              className={cn("inline-flex items-center gap-2 rounded-xl py-1.5 pr-3 pl-1.5 text-[12.5px] font-semibold ring-1 transition", on ? "bg-primary/[0.06] ring-2 ring-primary" : "ring-border hover:bg-muted")}
            >
              <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br text-white", t.gradient)} style={t.style}>
                <PackageIcon icon={p.icon} image={p.iconImage} className="h-4 w-4" />
              </span>
              {p.name}
              {on && <Check className="h-3.5 w-3.5 text-primary" />}
            </button>
          );
        })}
      </div>
      {value && (
        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <div className="inline-flex rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Billing">
            {(["monthly", "yearly"] as const).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={cycle === c}
                onClick={() => pick(packages.find((p) => p._id === value.packageId) ?? null, c)}
                className={cn("rounded-md px-2.5 py-1 font-semibold", cycle === c ? "bg-card shadow-sm" : "text-muted-foreground")}
              >
                {c === "monthly" ? "Monthly" : "Yearly"}
              </button>
            ))}
          </div>
          <span className="text-muted-foreground">
            {formatMoney(value.price)} / {cycle === "monthly" ? "month" : "year"} list price, no invoice raised
          </span>
        </div>
      )}
    </fieldset>
  );
}

/** Assigns the chosen package to a newly registered school. Never throws. */
export async function assignFeaturePackage(schoolId: string, choice: FeaturePackageChoice, startDate: string): Promise<string | null> {
  try {
    await saRequest(`/superadmin/subscriptions/schools/${schoolId}`, {
      method: "PUT",
      body: {
        packageId: choice.packageId,
        billingCycle: choice.billingCycle,
        negotiatedPrice: choice.price,
        startDate: startDate || new Date().toISOString().slice(0, 10),
        status: "active",
        paymentStatus: "pending",
        createInvoice: false,
        notes: "Assigned at registration.",
      },
    });
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "Unknown error";
  }
}
