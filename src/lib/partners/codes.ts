import crypto from "crypto";
import type { AmountType, CommissionPlan, IPartnerPromoCode } from "@/models/partners/PartnerPromoCode";

// Pure promo-code / money rules. No database access, so they are shared
// by routes, services and the client-facing serializers.

export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,23}$/;

export function normalizeCode(raw: unknown): string {
  return String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

/** "Priya Sharma" -> "PRIYA" + 4 random chars, e.g. "PRIYA7K2Q". Unambiguous characters only. */
export function suggestCode(name: string): string {
  const base = name.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 8) || "PARTNER";
  return `${base}${randomSuffix(4)}`;
}

const SUFFIX_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function randomSuffix(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) out += SUFFIX_CHARS[crypto.randomInt(0, SUFFIX_CHARS.length)];
  return out;
}

export const roundMoney = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Amount off for a given price. Percentages are capped at 100, flat at the price itself. */
export function discountFor(price: number, type: AmountType, value: number): number {
  if (price <= 0 || value <= 0) return 0;
  const off = type === "percentage" ? (price * Math.min(value, 100)) / 100 : value;
  return roundMoney(Math.min(off, price));
}

/** Commission earned on one payment. */
export function commissionFor(paid: number, type: AmountType, value: number): number {
  if (paid <= 0 || value <= 0) return 0;
  return roundMoney(type === "percentage" ? (paid * Math.min(value, 100)) / 100 : value);
}

/** Commission terms that apply to a renewal, or null when the plan pays on the first payment only. */
export function renewalTerms(terms: { commissionType: AmountType; commissionValue: number; commissionPlan: CommissionPlan; renewalCommissionValue: number | null }) {
  if (terms.commissionPlan !== "lifetime") return null;
  return { type: terms.commissionType, value: terms.renewalCommissionValue ?? terms.commissionValue };
}

export type EffectiveCodeStatus = "active" | "disabled" | "expired" | "exhausted";

/** What a code really is right now: a stored "active" code may be past its date or out of uses. */
export function effectiveCodeStatus(code: Pick<IPartnerPromoCode, "status" | "expiresAt" | "usageLimit" | "usedCount">, now = Date.now()): EffectiveCodeStatus {
  if (code.status === "disabled") return "disabled";
  if (code.status === "expired" || (code.expiresAt && new Date(code.expiresAt).getTime() < now)) return "expired";
  if (code.usageLimit != null && code.usedCount >= code.usageLimit) return "exhausted";
  return "active";
}

export function describeAmount(type: AmountType, value: number): string {
  return type === "percentage" ? `${value}%` : `₹${value.toLocaleString("en-IN")}`;
}

export function referralLink(origin: string, code: string): string {
  return `${origin}/register?ref=${encodeURIComponent(code)}`;
}
