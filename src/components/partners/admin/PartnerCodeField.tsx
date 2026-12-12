"use client";

import { useState } from "react";
import { BadgePercent, Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saRequest } from "@/lib/superAdminApi";

// Optional partner promo code on the Register School dialog. Checks the
// code with the Partner module and hands back its discount; the dialog
// takes the discount off the total and sends the code with the request.

export interface AppliedPartnerCode {
  code: string;
  partnerName: string | null;
  discountType: "flat" | "percentage";
  discountValue: number;
  discountLabel: string;
}

/** Whole-rupee discount on a total (the school API stores whole rupees). */
export function partnerDiscount(total: number, applied: AppliedPartnerCode | null): number {
  if (!applied || total <= 0) return 0;
  const off = applied.discountType === "percentage" ? (total * Math.min(applied.discountValue, 100)) / 100 : applied.discountValue;
  return Math.min(total, Math.round(off));
}

export function PartnerCodeField({ value, onChange }: { value: AppliedPartnerCode | null; onChange: (v: AppliedPartnerCode | null) => void }) {
  const [text, setText] = useState(value?.code ?? "");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  const apply = async () => {
    const code = text.trim().toUpperCase();
    if (!code) return;
    setChecking(true);
    setError("");
    try {
      const json = await saRequest<{ data: { valid: boolean; message?: string } & Partial<AppliedPartnerCode> }>(`/superadmin/partners/promo-codes/validate?code=${encodeURIComponent(code)}`);
      if (json.data.valid) onChange(json.data as AppliedPartnerCode);
      else {
        onChange(null);
        setError(json.data.message || "That code can't be used.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't check the code.");
    } finally {
      setChecking(false);
    }
  };

  const clear = () => {
    onChange(null);
    setText("");
    setError("");
  };

  return (
    <div className="space-y-1.5 sm:col-span-2">
      <Label htmlFor="partner-code">
        Partner code <span className="font-normal text-muted-foreground">(optional)</span>
      </Label>
      {value ? (
        <div className="flex items-center gap-3 rounded-xl bg-success/[0.07] px-3.5 py-2.5 ring-1 ring-success/25">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-success/15 text-success">
            <Check className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 text-[13px]">
            <p className="font-semibold text-foreground">
              {value.code} · {value.discountLabel} off
            </p>
            <p className="truncate text-[12px] text-muted-foreground">{value.partnerName ? `Referred by ${value.partnerName}` : "Partner promo code"}</p>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={clear} aria-label="Remove partner code">
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <div className="relative flex-1">
            <BadgePercent className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="partner-code"
              value={text}
              onChange={(e) => {
                setText(e.target.value.toUpperCase().replace(/\s/g, ""));
                setError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  apply();
                }
              }}
              placeholder="e.g. PRIYA7K2Q"
              maxLength={24}
              aria-invalid={!!error}
              className="h-11 rounded-xl pl-9 uppercase"
            />
          </div>
          <Button type="button" variant="outline" className="h-11 rounded-xl px-4" onClick={apply} disabled={!text.trim() || checking}>
            {checking ? <Loader2 className="animate-spin" /> : "Apply"}
          </Button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-[12px] text-destructive">{error}</p>
      ) : (
        !value && <p className="text-[11.5px] text-muted-foreground">If a creator partner referred this school, their code credits them and applies the school&apos;s discount.</p>
      )}
    </div>
  );
}
