import type { CategoryRecord, InvoiceRecord, LicenseRecord, NotificationRecord, OrderItem, SubscriptionRecord } from "@/components/subscriptions/shared/types";

export type FeatureState = "included" | "addon" | "locked" | "coming_soon" | "unavailable";
export type AddonCycle = "monthly" | "yearly" | "lifetime";

export interface SchoolFeature {
  key: string;
  name: string;
  description: string;
  highlights: string[];
  category: string;
  icon: string;
  dependencies: string[];
  state: FeatureState;
  renewable: boolean;
  license: { licenseNo: string; endDate: string | null; billingCycle: string } | null;
  price: { monthly: number; yearly: number; lifetime: number; custom: boolean; list: { monthlyPrice: number; yearlyPrice: number; defaultPrice: number } | null };
}

export interface SchoolOverview {
  school: { name: string };
  subscription: SubscriptionRecord | null;
  package: { _id: string; name: string; tagline: string; color: string; description: string; highlights?: string[]; badge?: string; icon?: string; iconImage?: string } | null;
  features: SchoolFeature[];
  categories: CategoryRecord[];
  openRequest: { toPackageName: string; billingCycle: string; createdAt: string } | null;
  licenses: LicenseRecord[];
  dueInvoices: Pick<InvoiceRecord, "_id" | "invoiceNo" | "total" | "dueDate" | "kind" | "issuedAt">[];
  openOrders: { _id: string; orderNo: string; total: number; items: OrderItem[]; status: string; createdAt: string; razorpayOrderId: string | null }[];
  notifications: NotificationRecord[];
  unread: number;
  store: { enabled: boolean; online: boolean; taxPercent: number; taxLabel: string; renewalWindowDays: number };
}

/** Billing cycles a feature can be bought on (a cycle with no price isn't offered). */
export function cyclesFor(f: SchoolFeature): AddonCycle[] {
  const out: AddonCycle[] = [];
  if (f.price.monthly > 0) out.push("monthly");
  if (f.price.yearly > 0) out.push("yearly");
  if (f.price.lifetime > 0) out.push("lifetime");
  return out;
}

export function priceFor(f: SchoolFeature, cycle: AddonCycle): number {
  return cycle === "monthly" ? f.price.monthly : cycle === "yearly" ? f.price.yearly : f.price.lifetime;
}

export const CYCLE_SUFFIX: Record<AddonCycle, string> = { monthly: "/ month", yearly: "/ year", lifetime: "one-time" };

/** Lowest headline price, shown as "from ₹X / month" on locked features. */
export function cheapestPrice(f: SchoolFeature): { amount: number; suffix: string } | null {
  if (f.price.monthly > 0) return { amount: f.price.monthly, suffix: CYCLE_SUFFIX.monthly };
  if (f.price.yearly > 0) return { amount: f.price.yearly, suffix: CYCLE_SUFFIX.yearly };
  if (f.price.lifetime > 0) return { amount: f.price.lifetime, suffix: CYCLE_SUFFIX.lifetime };
  return null;
}
