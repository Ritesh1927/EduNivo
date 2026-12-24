"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Check, Clock, Crown, Loader2, Send } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSaData } from "@/components/partners/admin/kit";
import { schoolRequest } from "@/lib/subscriptions/client";
import { cn } from "@/lib/utils";
import { formatMoney, type CategoryRecord } from "@/lib/subscriptions/options";
import { PlanComparison, type CompareFeature, type ComparePackage } from "@/components/subscriptions/shared/PlanComparison";
import { packageTheme } from "@/components/subscriptions/shared/icons";
import { fmtDate } from "@/components/subscriptions/shared/status";

interface PlansData {
  packages: (Omit<ComparePackage, "monthly" | "yearly" | "listMonthly" | "listYearly"> & {
    ctaLabel?: string;
    sortOrder: number;
    price: { monthly: number; yearly: number; listMonthly: number; listYearly: number; custom: boolean };
  })[];
  features: CompareFeature[];
  categories: CategoryRecord[];
  currentPackageId: string | null;
  ownedKeys: string[];
  openRequest: { toPackageName: string; billingCycle: string; createdAt: string } | null;
}

// Compare plans + "Request upgrade". The EduNivo team makes the change and
// agrees the price, so a request never changes the school's plan by itself.
export default function ComparePlansPage() {
  const { user } = useAuth();
  if (user && user.role !== "schooladmin") {
    return (
      <div className="space-y-6">
        <PageHeader icon={Crown} title="Compare plans" accent="violet" />
        <div className="card-premium p-8 text-center text-sm text-muted-foreground">Only the school admin can view and change the plan.</div>
      </div>
    );
  }
  return <Plans />;
}

function Plans() {
  const { data, error, reload } = useSaData<PlansData>("/subscription/plans", schoolRequest);
  const [target, setTarget] = useState<PlansData["packages"][number] | null>(null);
  const [cycle, setCycle] = useState<"monthly" | "yearly">("yearly");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  if (error && !data) {
    return (
      <div className="space-y-6">
        <PageHeader icon={Crown} title="Compare plans" accent="violet" />
        <div className="card-premium flex flex-col items-center gap-3 p-10 text-center">
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" onClick={reload} className="rounded-xl">Try again</Button>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72 rounded-xl" />
        <Skeleton className="h-[560px] rounded-2xl" />
      </div>
    );
  }

  const current = data.packages.find((p) => p._id === data.currentPackageId);
  const rank = (p: { sortOrder: number; price: { yearly: number } }) => p.price.yearly * 1000 + p.sortOrder;
  const packages: ComparePackage[] = data.packages.map((p) => ({
    ...p,
    monthly: p.price.monthly,
    yearly: p.price.yearly,
    listMonthly: p.price.listMonthly,
    listYearly: p.price.listYearly,
  }));

  const send = async () => {
    if (!target) return;
    setSending(true);
    try {
      const res = await schoolRequest("/subscription/upgrade-request", { method: "POST", body: { packageId: target._id, billingCycle: cycle, message: message.trim() } });
      toast.success(res.message || "Request sent.");
      setTarget(null);
      setMessage("");
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send the request.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Crown}
        title="Compare plans"
        subtitle="Every plan, feature by feature. Plans differ only in what they include."
        accent="violet"
        actions={
          <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/subscription" />} className="h-10 rounded-xl">
            <ArrowLeft className="h-4 w-4" /> My Subscription
          </Button>
        }
      />

      {data.openRequest && (
        <div className="flex items-start gap-3 rounded-2xl bg-sky-500/10 p-4 text-[13.5px] ring-1 ring-sky-500/30">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" />
          <p>
            You asked to move to <strong>{data.openRequest.toPackageName}</strong> ({data.openRequest.billingCycle}) on {fmtDate(data.openRequest.createdAt)}. Our team will contact you to confirm the change and price.
          </p>
        </div>
      )}

      <div className="card-premium p-4 sm:p-5">
        <PlanComparison
          packages={packages}
          features={data.features}
          categories={data.categories}
          currentId={data.currentPackageId}
          cta={(p) => {
            const full = data.packages.find((x) => x._id === p._id)!;
            if (p._id === data.currentPackageId) {
              return (
                <Button variant="outline" disabled className="h-9 w-full rounded-xl">
                  <Check className="h-4 w-4" /> Current plan
                </Button>
              );
            }
            const t = packageTheme(p.color);
            const isUp = !current || rank(full) > rank(current);
            return (
              <Button
                className={cn("h-9 w-full rounded-xl bg-gradient-to-r text-white hover:opacity-95", t.gradient)}
                style={t.style}
                disabled={!!data.openRequest}
                onClick={() => {
                  setCycle("yearly");
                  setTarget(full);
                }}
              >
                {full.ctaLabel || (isUp ? `Upgrade to ${p.name}` : `Switch to ${p.name}`)}
              </Button>
            );
          }}
        />
      </div>

      <Dialog open={!!target} onOpenChange={(o) => !sending && !o && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request the {target?.name} plan</DialogTitle>
            <DialogDescription>
              We&apos;ll contact you to confirm the change and send an invoice. Your current plan stays as it is until then.
            </DialogDescription>
          </DialogHeader>
          {target && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Billing">
                {(["monthly", "yearly"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={cycle === c}
                    onClick={() => setCycle(c)}
                    className={cn("rounded-xl p-3 text-left ring-1 transition", cycle === c ? "bg-primary/10 ring-primary" : "ring-border hover:bg-muted")}
                  >
                    <p className="text-[12px] font-semibold text-muted-foreground">{c === "monthly" ? "Monthly" : "Yearly"}</p>
                    <p className="font-heading text-[18px] font-bold tabular-nums">
                      {formatMoney(c === "monthly" ? target.price.monthly : target.price.yearly)}
                      <span className="text-[11.5px] font-medium text-muted-foreground">/{c === "monthly" ? "mo" : "yr"}</span>
                    </p>
                  </button>
                ))}
              </div>
              <div>
                <label htmlFor="up-msg" className="mb-1.5 block text-[13px] font-medium">Message (optional)</label>
                <Textarea id="up-msg" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={3} placeholder="Anything we should know? e.g. preferred start date." className="rounded-xl" />
              </div>
              <p className="text-[12px] text-muted-foreground">Prices before tax.</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setTarget(null)} disabled={sending}>Cancel</Button>
            <Button className="rounded-xl" onClick={send} disabled={sending}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
