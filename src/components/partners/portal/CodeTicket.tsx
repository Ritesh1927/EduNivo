"use client";

import { toast } from "sonner";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/superAdminApi";
import { amountLabel, PartnerStatus } from "@/components/partners/admin/kit";
import type { PortalMe } from "./types";
import { PORTAL_CARD } from "./ui";

// A partner promo code shown as a ticket. Used on the dashboard and the Promo codes page.

const shareText = (c: PortalMe["codes"][number]) =>
  `Run your whole school on EduNivo: admissions, attendance, fees and parent updates in one place. Get ${amountLabel(c.discountType, c.discountValue)} off with my code ${c.code}.`;

export async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error("Couldn't copy", { description: text });
  }
}

/** Promo code as a ticket: code + link + actions on the left, terms on the tear-off stub. */
export function CodeTicket({ c }: { c: PortalMe["codes"][number] }) {
  const usable = c.status === "active";
  const share = async () => {
    if (navigator.share) await navigator.share({ title: "EduNivo School ERP", text: shareText(c), url: c.link }).catch(() => {});
    else copy(c.link, "Referral link");
  };
  return (
    <article className={cn(PORTAL_CARD, "relative flex min-w-0 flex-col overflow-hidden sm:flex-row", !usable && "opacity-80")}>
      <div className="min-w-0 flex-1 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-semibold text-muted-foreground">Promo code</span>
          <PartnerStatus status={c.status} />
        </div>
        <p className="mt-1 font-heading text-[26px] leading-tight font-extrabold tracking-[0.1em] break-all text-foreground">{c.code}</p>
        <div className="mt-4 flex items-center gap-1.5 rounded-xl bg-muted/70 p-1.5 pl-3 ring-1 ring-border/60">
          <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-muted-foreground" title={c.link}>{c.link}</span>
          <Button variant="ghost" size="sm" className="h-8 shrink-0 rounded-lg" onClick={() => copy(c.link, "Referral link")} aria-label="Copy referral link"><Copy /> <span className="max-sm:sr-only">Copy</span></Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" className="h-9 rounded-lg bg-[#25D366] font-semibold text-white hover:bg-[#1ebe5b]" disabled={!usable} nativeButton={false} render={<a href={`https://wa.me/?text=${encodeURIComponent(`${shareText(c)} ${c.link}`)}`} target="_blank" rel="noopener noreferrer" />}>
            <MessageCircle /> WhatsApp
          </Button>
          <Button size="sm" variant="outline" className="h-9 rounded-lg" onClick={share} disabled={!usable}><Share2 /> Share</Button>
          <Button size="sm" variant="outline" className="h-9 rounded-lg" onClick={() => copy(c.code, "Code")}><Copy /> Code</Button>
        </div>
        {!usable && <p className="mt-3 text-[12px] text-muted-foreground">This code isn&apos;t taking new referrals. Request a new one from Promo codes.</p>}
      </div>
      {/* Tear-off stub */}
      <div className="relative border-t border-dashed border-border sm:w-[190px] sm:border-t-0 sm:border-l">
        <span className="absolute -top-3 -left-3 hidden h-6 w-6 rounded-full bg-[#f6f6fd] ring-1 ring-border/70 sm:block" aria-hidden />
        <span className="absolute -bottom-3 -left-3 hidden h-6 w-6 rounded-full bg-[#f6f6fd] ring-1 ring-border/70 sm:block" aria-hidden />
        <dl className="grid h-full grid-cols-2 gap-3 bg-primary/[0.035] p-5 sm:grid-cols-1 sm:content-center">
          <div>
            <dt className="text-[11.5px] text-muted-foreground">School saves</dt>
            <dd className="font-heading text-[18px] font-extrabold text-foreground">{amountLabel(c.discountType, c.discountValue)}</dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-muted-foreground">You earn</dt>
            <dd className="font-heading text-[18px] font-extrabold text-primary">{amountLabel(c.commissionType, c.commissionValue)}</dd>
            <dd className="text-[11px] text-muted-foreground">{c.commissionPlan === "lifetime" ? "on every payment" : "on first payment"}</dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-[11.5px] text-muted-foreground">Valid until</dt>
            <dd className="text-[13px] font-semibold text-foreground">{c.expiresAt ? formatDate(c.expiresAt) : "No expiry"}</dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
