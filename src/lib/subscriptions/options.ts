// Shared constants for the Subscription & Feature Licensing module. Safe to
// import from client and server code (no Mongoose, no Node APIs).
//
// The module is additive: it never edits an existing ERP module. The only
// link to the rest of the app is MODULE_ROUTES below -- the sidebar keys
// and dashboard paths a licensed feature unlocks when the Super Admin turns
// on "Enforce feature access" in Subscription Settings (off by default).

export const FEATURE_CATEGORIES = ["core", "academics", "operations", "finance_hr", "insights", "platform"] as const;
export type FeatureCategory = (typeof FEATURE_CATEGORIES)[number];
export const FEATURE_CATEGORY_LABELS: Record<FeatureCategory, string> = {
  core: "Core",
  academics: "Academics",
  operations: "Operations",
  finance_hr: "Finance & HR",
  insights: "Insights & AI",
  platform: "Platform & Growth",
};

export const FEATURE_STATUSES = ["active", "inactive", "coming_soon"] as const;
export type FeatureStatus = (typeof FEATURE_STATUSES)[number];
export const FEATURE_VISIBILITY = ["public", "private"] as const;
export type FeatureVisibility = (typeof FEATURE_VISIBILITY)[number];

export const PACKAGE_STATUSES = ["draft", "published", "archived"] as const;
export type PackageStatus = (typeof PACKAGE_STATUSES)[number];
export const PACKAGE_COLORS = ["slate", "blue", "violet", "amber", "emerald", "rose"] as const;
export type PackageColor = (typeof PACKAGE_COLORS)[number];

export const SUBSCRIPTION_CYCLES = ["monthly", "quarterly", "half_yearly", "yearly", "custom"] as const;
export type SubscriptionCycle = (typeof SUBSCRIPTION_CYCLES)[number];
export const CYCLE_MONTHS: Record<Exclude<SubscriptionCycle, "custom">, number> = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 };
export const CYCLE_LABELS: Record<string, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  half_yearly: "Half-yearly",
  yearly: "Yearly",
  custom: "Custom",
  lifetime: "One-time",
};

/** How an add-on can be bought from the store. */
export const ADDON_CYCLES = ["monthly", "yearly", "lifetime"] as const;
export type AddonCycle = (typeof ADDON_CYCLES)[number];

export const SUBSCRIPTION_STATUSES = ["trial", "active", "expired", "suspended", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export const SUB_PAYMENT_STATUSES = ["paid", "pending", "overdue", "partial"] as const;
export type SubPaymentStatus = (typeof SUB_PAYMENT_STATUSES)[number];

export const ORDER_STATUSES = ["pending", "payment_pending", "paid", "verified", "activated", "cancelled", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pending",
  payment_pending: "Payment Pending",
  paid: "Paid",
  verified: "Verified",
  activated: "Activated",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const LICENSE_STATUSES = ["active", "expired", "revoked", "refunded"] as const;
export type LicenseStatus = (typeof LICENSE_STATUSES)[number];
export const LICENSE_SOURCES = ["addon", "manual"] as const;

export const PAYMENT_METHODS = ["razorpay", "bank_transfer", "upi", "cash", "cheque", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  razorpay: "Razorpay (online)",
  bank_transfer: "Bank transfer",
  upi: "UPI",
  cash: "Cash",
  cheque: "Cheque",
  other: "Other",
};

export const INVOICE_STATUSES = ["paid", "due", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_KINDS = ["subscription", "renewal", "addon"] as const;

/**
 * Existing dashboard modules a feature can unlock. Keys are the sidebar's
 * existing `featureKey` values (components/dashboard/AppSidebar.tsx); paths
 * are the pages that belong to each. "dashboard" is always open.
 */
export const MODULE_ROUTES: Record<string, { label: string; paths: string[] }> = {
  dashboard: { label: "Dashboard", paths: [] },
  students: { label: "Students", paths: ["/dashboard/students"] },
  teachers: { label: "Staff", paths: ["/dashboard/teachers"] },
  classes: { label: "Classes", paths: ["/dashboard/classes"] },
  attendance: { label: "Attendance", paths: ["/dashboard/attendance"] },
  exams: { label: "Exams", paths: ["/dashboard/exams"] },
  homework: { label: "Homework", paths: ["/dashboard/homework"] },
  timetable: { label: "Timetable", paths: ["/dashboard/timetable"] },
  materials: { label: "Study Materials", paths: ["/dashboard/study-materials"] },
  fees: { label: "Fees", paths: ["/dashboard/fees"] },
  notices: { label: "Notices", paths: ["/dashboard/notices"] },
  chat: { label: "Communication", paths: ["/dashboard/chat"] },
  reports: { label: "Reports", paths: ["/dashboard/reports", "/dashboard/progress"] },
  ai: { label: "AI Assistant", paths: ["/dashboard/ai"] },
};
export const MODULE_KEYS = Object.keys(MODULE_ROUTES);

/** The module key a dashboard path belongs to (null = not a gated module). */
export function moduleForPath(pathname: string): string | null {
  for (const [key, m] of Object.entries(MODULE_ROUTES)) {
    if (m.paths.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return key;
  }
  return null;
}

/** Fired in the browser after a purchase/activation so nav + gates refetch. */
export const SUBSCRIPTION_CHANGED_EVENT = "edunivo:subscription-changed";

export const FEATURE_KEY_RE = /^[a-z][a-z0-9_]{1,39}$/;

export function roundMoney(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function formatMoney(n: number, opts: { decimals?: boolean } = {}): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: opts.decimals ? 2 : 0,
    maximumFractionDigits: opts.decimals ? 2 : 0,
  }).format(Number(n) || 0);
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  // 31 Jan + 1 month -> 28/29 Feb, not 2/3 Mar.
  if (d.getDate() < day) d.setDate(0);
  return d;
}

export function daysUntil(date: Date | string | null | undefined, now = Date.now()): number | null {
  if (!date) return null;
  return Math.ceil((new Date(date).getTime() - now) / 86_400_000);
}
