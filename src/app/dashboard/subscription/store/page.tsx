"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Check, CheckCircle2, Info, Loader2, Lock, Search, ShieldCheck, ShoppingCart, Sparkles, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSaData } from "@/components/partners/admin/kit";
import { announceSubscriptionChange, schoolRequest } from "@/lib/subscriptions/client";
import { categoryName, formatMoney, roundMoney, type CategoryRecord } from "@/lib/subscriptions/options";
import { FeatureIcon, categoryTint } from "@/components/subscriptions/shared/icons";
import { fmtDate } from "@/components/subscriptions/shared/status";
import { FeatureDetailDialog } from "@/components/subscriptions/school/FeatureDetailDialog";
import { payOrder, type GatewayCheckout } from "@/components/subscriptions/school/checkout";
import { CYCLE_SUFFIX, cyclesFor, priceFor, type AddonCycle, type SchoolFeature, type SchoolOverview } from "@/components/subscriptions/school/types";
import { cn } from "@/lib/utils";

interface CartItem {
  key: string;
  cycle: AddonCycle;
}

const CYCLE_NAME: Record<AddonCycle, string> = { monthly: "Monthly", yearly: "Yearly", lifetime: "One-time" };

export default function AddonStorePage() {
  const { user } = useAuth();
  if (user && user.role !== "schooladmin") {
    return (
      <div className="space-y-6">
        <PageHeader icon={ShoppingCart} title="Add-on Store" accent="violet" />
        <div className="card-premium p-8 text-center text-sm text-muted-foreground">Only the school admin can buy add-ons.</div>
      </div>
    );
  }
  return (
    <Suspense fallback={<StoreSkeleton />}>
      <Store />
    </Suspense>
  );
}

function StoreSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-72 rounded-xl" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="hidden h-80 rounded-2xl lg:block" />
      </div>
    </div>
  );
}

const isOwned = (f: SchoolFeature | undefined) => !!f && (f.state === "included" || f.state === "addon");
const isBuyable = (f: SchoolFeature | undefined): f is SchoolFeature => !!f && (f.state === "locked" || f.renewable) && cyclesFor(f).length > 0;
const defaultCycle = (f: SchoolFeature): AddonCycle => {
  const c = cyclesFor(f);
  return c.includes("yearly") ? "yearly" : c[0];
};

function Store() {
  const router = useRouter();
  const params = useSearchParams();
  const preselect = params.get("add");
  const { data, error, reload } = useSaData<SchoolOverview>("/subscription/overview", schoolRequest);
  // null = untouched, so ?add=<key> can seed the cart without an effect.
  const [cartState, setCartState] = useState<CartItem[] | null>(null);
  const [cycles, setCycles] = useState<Record<string, AddonCycle>>({});
  const [category, setCategory] = useState<string>("all");
  const [q, setQ] = useState("");
  const [learn, setLearn] = useState<SchoolFeature | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [done, setDone] = useState<{ kind: "paid" | "manual"; orderNo: string; names: string[] } | null>(null);

  const byKey = useMemo(() => new Map((data?.features ?? []).map((f) => [f.key, f])), [data]);

  const cart: CartItem[] = useMemo(() => {
    if (cartState) return cartState;
    const f = preselect ? byKey.get(preselect) : undefined;
    if (!isBuyable(f)) return [];
    return withDependencies([{ key: f.key, cycle: defaultCycle(f) }], byKey).items;
  }, [cartState, preselect, byKey]);

  if (!data) {
    if (error)
      return (
        <div className="space-y-6">
          <PageHeader icon={ShoppingCart} title="Add-on Store" accent="violet" />
          <div className="card-premium flex flex-col items-center gap-3 p-10 text-center">
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" className="rounded-xl" onClick={reload}>Try again</Button>
          </div>
        </div>
      );
    return <StoreSkeleton />;
  }

  const names = new Map(data.features.map((f) => [f.key, f.name]));
  const buyable = data.features.filter(isBuyable);
  const owned = data.features.filter(isOwned).length;
  const needle = q.trim().toLowerCase();
  const shown = buyable.filter(
    (f) => (category === "all" || f.category === category) && (!needle || f.name.toLowerCase().includes(needle) || f.description.toLowerCase().includes(needle)),
  );
  const allCategories: CategoryRecord[] = data.categories ?? [];
  const categories = allCategories.filter((c) => buyable.some((f) => f.category === c.key)).map((c) => c.key);

  const cycleOf = (f: SchoolFeature) => cart.find((i) => i.key === f.key)?.cycle ?? cycles[f.key] ?? defaultCycle(f);

  const add = (f: SchoolFeature) => {
    const { items, added, blocked } = withDependencies([...cart, { key: f.key, cycle: cycleOf(f) }], byKey);
    if (blocked) {
      toast.error(`${f.name} needs ${blocked}, which isn't available to add right now. Please contact us.`);
      return;
    }
    setCartState(items);
    if (added.length) toast.info(`Also added ${added.map((k) => names.get(k) ?? k).join(", ")} — ${f.name} needs ${added.length === 1 ? "it" : "them"}.`);
  };

  const remove = (key: string) => {
    // Anything in the cart that needs this feature (and doesn't already own it) goes too.
    const drop = new Set([key]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const i of cart) {
        if (drop.has(i.key)) continue;
        const deps = byKey.get(i.key)?.dependencies ?? [];
        if (deps.some((d) => drop.has(d) && !isOwned(byKey.get(d)))) {
          drop.add(i.key);
          grew = true;
        }
      }
    }
    setCartState(cart.filter((i) => !drop.has(i.key)));
    if (drop.size > 1) toast.info(`Also removed ${[...drop].filter((k) => k !== key).map((k) => names.get(k) ?? k).join(", ")}, which needs it.`);
  };

  const setCycle = (f: SchoolFeature, cycle: AddonCycle) => {
    setCycles((c) => ({ ...c, [f.key]: cycle }));
    if (cart.some((i) => i.key === f.key)) setCartState(cart.map((i) => (i.key === f.key ? { ...i, cycle } : i)));
  };

  const lines = cart.flatMap((i) => {
    const f = byKey.get(i.key);
    return f ? [{ f, cycle: i.cycle, price: priceFor(f, i.cycle) }] : [];
  });
  const subtotal = roundMoney(lines.reduce((s, l) => s + l.price, 0));
  const tax = roundMoney((subtotal * data.store.taxPercent) / 100);
  const total = roundMoney(subtotal + tax);

  const checkout = async () => {
    if (!cart.length || placing) return;
    setPlacing(true);
    try {
      const res = await schoolRequest<{ data: { order: { _id: string; orderNo: string; total: number }; checkout: GatewayCheckout | null }; message: string }>("/subscription/orders", {
        method: "POST",
        body: { items: cart.map((i) => ({ featureKey: i.key, cycle: i.cycle })) },
      });
      const { order, checkout: gw } = res.data;
      const bought = lines.map((l) => l.f.name);
      if (!gw) {
        setCartState([]);
        setSheetOpen(false);
        setDone({ kind: "manual", orderNo: order.orderNo, names: bought });
        return;
      }
      setSheetOpen(false);
      const result = await payOrder({
        orderId: order._id,
        checkout: gw,
        description: `${bought.length} add-on${bought.length === 1 ? "" : "s"} · ${order.orderNo}`,
        schoolName: data.school.name,
        onFailed: (m) => toast.error(m),
      });
      if (result === "paid") {
        setCartState([]);
        announceSubscriptionChange();
        setDone({ kind: "paid", orderNo: order.orderNo, names: bought });
        reload();
      } else {
        toast.info("Checkout closed. Your order is saved — pay for it any time from My Subscription. If you already paid, it switches on by itself in a few minutes.");
        reload();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Checkout failed.");
      reload();
    } finally {
      setPlacing(false);
    }
  };

  const cartPanel = (
    <CartPanel
      lines={lines}
      subtotal={subtotal}
      tax={tax}
      total={total}
      taxLabel={data.store.taxLabel}
      taxPercent={data.store.taxPercent}
      online={data.store.online}
      placing={placing}
      onRemove={remove}
      onCheckout={checkout}
    />
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ShoppingCart}
        title="Add-on Store"
        subtitle="Add modules to your plan. They switch on as soon as payment is confirmed."
        accent="violet"
        actions={
          <Button variant="outline" nativeButton={false} render={<Link href="/dashboard/subscription" />} className="h-10 rounded-xl">
            <ArrowLeft className="h-4 w-4" /> My Subscription
          </Button>
        }
      />

      {!data.store.enabled ? (
        <div className="card-premium flex flex-col items-center gap-3 p-10 text-center">
          <Lock className="h-6 w-6 text-muted-foreground" aria-hidden />
          <p className="font-semibold">The Add-on Store is closed right now</p>
          <p className="max-w-md text-sm text-muted-foreground">To add features to your plan, please contact the EduNivo team and we&apos;ll set it up for you.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-5">
            {!data.store.online && (
              <p className="flex items-start gap-2 rounded-2xl border border-sky-500/25 bg-sky-500/8 px-4 py-3 text-[13px] text-sky-800 dark:text-sky-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                Online payment isn&apos;t switched on yet. Place your order and our team will share payment details, then activate it once paid.
              </p>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search add-ons…" className="h-10 rounded-xl pl-9" aria-label="Search add-ons" />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Category">
                {(["all", ...categories] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    aria-pressed={category === c}
                    className={cn(
                      "shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1 ring-inset transition-colors",
                      category === c ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-muted-foreground ring-border hover:text-foreground",
                    )}
                  >
                    {c === "all" ? "All" : categoryName(c, allCategories)}
                  </button>
                ))}
              </div>
            </div>

            {buyable.length === 0 ? (
              <div className="card-premium flex flex-col items-center gap-3 p-10 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" aria-hidden />
                </span>
                <p className="font-semibold">You already have everything</p>
                <p className="text-sm text-muted-foreground">Every available module is part of your plan.</p>
              </div>
            ) : shown.length === 0 ? (
              <p className="card-premium px-5 py-14 text-center text-sm text-muted-foreground">No add-ons match your search.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {shown.map((f) => (
                  <StoreCard
                    key={f.key}
                    f={f}
                    cycle={cycleOf(f)}
                    inCart={cart.some((i) => i.key === f.key)}
                    names={names}
                    categories={allCategories}
                    byKey={byKey}
                    onCycle={(c) => setCycle(f, c)}
                    onAdd={() => add(f)}
                    onRemove={() => remove(f.key)}
                    onLearn={() => setLearn(f)}
                  />
                ))}
              </div>
            )}
            <p className="text-center text-xs text-muted-foreground">
              {owned} module{owned === 1 ? " is" : "s are"} already in your plan.{" "}
              <Link href="/dashboard/subscription" className="font-medium text-primary hover:underline">See what&apos;s included</Link>
            </p>
          </div>

          <aside className="sticky top-4 hidden lg:block" aria-label="Cart">
            {cartPanel}
          </aside>
        </div>
      )}

      {data.store.enabled && cart.length > 0 && (
        <div className="sticky bottom-24 z-20 lg:hidden">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-primary to-accent px-5 py-3.5 text-left text-white shadow-lg shadow-primary/30"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingCart className="h-4 w-4" aria-hidden /> {cart.length} item{cart.length === 1 ? "" : "s"}
            </span>
            <span className="text-sm font-bold tabular-nums">{formatMoney(total, { decimals: true })} · View cart</span>
          </button>
        </div>
      )}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl p-0">
          <SheetHeader className="px-5 pt-5">
            <SheetTitle>Your cart</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">{cartPanel}</div>
        </SheetContent>
      </Sheet>

      <FeatureDetailDialog feature={learn} names={names} categories={data.categories} onClose={() => setLearn(null)} storeEnabled={false} />

      <Dialog open={!!done} onOpenChange={(o) => !o && setDone(null)}>
        <DialogContent className="sm:max-w-md">
          {done && (
            <>
              <DialogHeader>
                <span className={cn("mb-2 flex h-12 w-12 items-center justify-center rounded-2xl", done.kind === "paid" ? "bg-emerald-500/10 text-emerald-600" : "bg-sky-500/10 text-sky-600")}>
                  {done.kind === "paid" ? <Sparkles className="h-6 w-6" aria-hidden /> : <Info className="h-6 w-6" aria-hidden />}
                </span>
                <DialogTitle>{done.kind === "paid" ? "Payment successful" : "Order placed"}</DialogTitle>
                <DialogDescription>
                  {done.kind === "paid"
                    ? `${done.names.join(", ")} ${done.names.length === 1 ? "is" : "are"} now active for your school. Your invoice is ready under Invoices.`
                    : `Order ${done.orderNo} is with our team. We'll share payment details and switch on ${done.names.join(", ")} once paid.`}
                </DialogDescription>
              </DialogHeader>
              <p className="text-xs text-muted-foreground">Order reference: <span className="font-mono">{done.orderNo}</span></p>
              <DialogFooter>
                <Button variant="outline" className="rounded-xl" onClick={() => setDone(null)}>Keep browsing</Button>
                <Button className="rounded-xl" onClick={() => router.push(done.kind === "paid" ? "/dashboard/subscription?tab=invoices" : "/dashboard/subscription?tab=orders")}>
                  {done.kind === "paid" ? "View invoice" : "View my orders"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * Adds every missing dependency of the cart's items (recursively), on the
 * same billing cycle where the dependency offers it. `blocked` names a
 * dependency the school can't buy (not offered, no price).
 */
function withDependencies(start: CartItem[], byKey: Map<string, SchoolFeature>): { items: CartItem[]; added: string[]; blocked: string | null } {
  const items = [...start];
  const added: string[] = [];
  for (let i = 0; i < items.length; i++) {
    const deps = byKey.get(items[i].key)?.dependencies ?? [];
    for (const d of deps) {
      const dep = byKey.get(d);
      if (isOwned(dep) || items.some((x) => x.key === d)) continue;
      if (!isBuyable(dep)) return { items: start, added: [], blocked: byKey.get(d)?.name ?? d };
      const cycle = cyclesFor(dep).includes(items[i].cycle) ? items[i].cycle : defaultCycle(dep);
      items.push({ key: d, cycle });
      added.push(d);
    }
  }
  return { items, added, blocked: null };
}

function StoreCard({
  f, cycle, inCart, names, categories, byKey, onCycle, onAdd, onRemove, onLearn,
}: {
  f: SchoolFeature;
  cycle: AddonCycle;
  inCart: boolean;
  names: Map<string, string>;
  categories: CategoryRecord[];
  byKey: Map<string, SchoolFeature>;
  onCycle: (c: AddonCycle) => void;
  onAdd: () => void;
  onRemove: () => void;
  onLearn: () => void;
}) {
  const options = cyclesFor(f);
  const price = priceFor(f, cycle);
  const lp = f.price.list;
  const list = !lp ? price : cycle === "monthly" ? lp.monthlyPrice : cycle === "yearly" ? lp.yearlyPrice : lp.defaultPrice;
  const yearlySaving = cycle === "yearly" && f.price.monthly > 0 ? Math.round((1 - f.price.yearly / (f.price.monthly * 12)) * 100) : 0;
  const missing = f.dependencies.filter((d) => !isOwned(byKey.get(d)));
  return (
    <article className={cn("card-premium flex flex-col p-5 transition-shadow", inCart && "ring-2 ring-primary/60")}>
      <div className="flex items-start gap-3">
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", categoryTint(f.category, categories))}>
          <FeatureIcon name={f.icon} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{categoryName(f.category, categories)}</p>
          <h3 className="font-semibold leading-tight">{f.name}</h3>
        </div>
        {f.renewable && f.license?.endDate && <span className="shrink-0 rounded-full bg-amber-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">Ends {fmtDate(f.license.endDate)}</span>}
      </div>
      <p className="mt-3 line-clamp-2 text-[13px] text-muted-foreground">{f.description}</p>
      {f.highlights.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {f.highlights.slice(0, 3).map((h) => (
            <li key={h} className="flex items-start gap-2 text-[13px]">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden /> <span className="line-clamp-1">{h}</span>
            </li>
          ))}
        </ul>
      )}
      {missing.length > 0 && <p className="mt-3 text-[12px] text-muted-foreground">Needs {missing.map((d) => names.get(d) ?? d).join(", ")} (added automatically)</p>}

      <div className="mt-auto pt-4">
        {options.length > 1 && (
          <div className="mb-3 inline-flex rounded-xl bg-muted/70 p-1" role="radiogroup" aria-label={`Billing for ${f.name}`}>
            {options.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={cycle === c}
                onClick={() => onCycle(c)}
                className={cn("rounded-lg px-3 py-1 text-xs font-semibold transition-colors", cycle === c ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
              >
                {CYCLE_NAME[c]}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold tabular-nums">{formatMoney(price)}</span>
              <span className="text-xs text-muted-foreground">{CYCLE_SUFFIX[cycle]}</span>
            </p>
            {f.price.custom && list > price ? (
              <p className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="mr-1 font-normal text-muted-foreground line-through">{formatMoney(list)}</span> Your school&apos;s price
              </p>
            ) : yearlySaving > 0 ? (
              <p className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">Save {yearlySaving}% vs monthly</p>
            ) : (
              <p className="text-[11.5px] text-muted-foreground">+ GST</p>
            )}
          </div>
          <div className="flex gap-1.5">
            <Button size="sm" variant="ghost" className="rounded-lg" onClick={onLearn}>
              Details
            </Button>
            {inCart ? (
              <Button size="sm" variant="outline" className="rounded-lg" onClick={onRemove} aria-label={`Remove ${f.name} from cart`}>
                <Check className="h-3.5 w-3.5 text-emerald-600" /> In cart
              </Button>
            ) : (
              <Button size="sm" className="rounded-lg" onClick={onAdd}>
                <ShoppingCart className="h-3.5 w-3.5" /> {f.renewable ? "Renew" : "Add"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function CartPanel({
  lines, subtotal, tax, total, taxLabel, taxPercent, online, placing, onRemove, onCheckout,
}: {
  lines: { f: SchoolFeature; cycle: AddonCycle; price: number }[];
  subtotal: number;
  tax: number;
  total: number;
  taxLabel: string;
  taxPercent: number;
  online: boolean;
  placing: boolean;
  onRemove: (key: string) => void;
  onCheckout: () => void;
}) {
  return (
    <div className="card-premium p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShoppingCart className="h-4 w-4 text-primary" aria-hidden /> Cart
        </h2>
        <span className="text-xs text-muted-foreground">{lines.length} item{lines.length === 1 ? "" : "s"}</span>
      </div>
      {lines.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Pick an add-on to get started.</p>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-border/60">
            {lines.map((l) => (
              <li key={l.f.key} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{l.f.name}</p>
                  <p className="text-xs text-muted-foreground">{CYCLE_NAME[l.cycle]}{l.f.renewable ? " · renewal" : ""}</p>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-sm font-semibold tabular-nums">{formatMoney(l.price)}</span>
                  <Button size="icon" variant="ghost" className="h-7 w-7 rounded-lg text-muted-foreground hover:text-destructive" onClick={() => onRemove(l.f.key)} aria-label={`Remove ${l.f.name}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <dl className="mt-2 space-y-1.5 border-t border-border/60 pt-3 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatMoney(subtotal, { decimals: true })}</dd>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <dt>
                {taxLabel} ({taxPercent}%)
              </dt>
              <dd className="tabular-nums">{formatMoney(tax, { decimals: true })}</dd>
            </div>
            <div className="flex justify-between pt-1.5 text-base font-bold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatMoney(total, { decimals: true })}</dd>
            </div>
          </dl>
          <Button className="mt-4 h-11 w-full rounded-xl bg-gradient-to-r from-primary to-accent font-semibold shadow-md shadow-primary/25" disabled={placing} onClick={onCheckout}>
            {placing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {online ? "Pay securely" : "Place order"}
          </Button>
          <p className="mt-2.5 text-center text-[11.5px] text-muted-foreground">
            {online ? "Payments by Razorpay. Final amount is confirmed on the next screen." : "No payment now — we'll send payment details."}
          </p>
        </>
      )}
    </div>
  );
}
