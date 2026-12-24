// Shared constants for the Subscription & Feature Licensing module. Safe to
// import from client and server code (no Mongoose, no Node APIs).
//
// The module is additive: it never edits an existing ERP module. Each
// catalog feature carries the dashboard pages and API routes it unlocks
// (pagePaths / apiPaths, edited by the Super Admin), which is the only link
// to the rest of the app -- and only when "Enforce feature access" is on in
// Subscription Settings (off by default). A new module later needs no code
// here: create the feature with its paths and add it to packages.

/** Feature categories are managed by the Super Admin (sub_feature_categories); these are the seeded defaults. */
export const CATEGORY_TONES = ["indigo", "violet", "sky", "amber", "emerald", "rose", "teal", "fuchsia", "orange", "slate"] as const;
export type CategoryTone = (typeof CATEGORY_TONES)[number];
export interface CategoryRecord {
  _id?: string;
  key: string;
  name: string;
  description: string;
  color: CategoryTone;
  sortOrder: number;
  features?: number;
}
export const DEFAULT_CATEGORIES: Omit<CategoryRecord, "_id" | "features">[] = [
  { key: "core", name: "Core", description: "Run the school day to day.", color: "indigo", sortOrder: 1 },
  { key: "academics", name: "Academics", description: "Teaching, learning and assessment.", color: "violet", sortOrder: 2 },
  { key: "operations", name: "Campus Operations", description: "Transport, hostel, library and the front office.", color: "sky", sortOrder: 3 },
  { key: "finance_hr", name: "Finance & HR", description: "Staff, payroll and money.", color: "amber", sortOrder: 4 },
  { key: "communication", name: "Communication", description: "Messages to parents, staff and students.", color: "teal", sortOrder: 5 },
  { key: "ai", name: "AI & Automation", description: "AI assistants and automated reports.", color: "fuchsia", sortOrder: 6 },
  { key: "insights", name: "Reports & Analytics", description: "Dashboards, reports and analytics.", color: "emerald", sortOrder: 7 },
  { key: "apps", name: "Mobile Apps", description: "Apps for parents, teachers and the school.", color: "orange", sortOrder: 8 },
  { key: "integrations", name: "Integrations & API", description: "Connect EduNivo to other systems.", color: "slate", sortOrder: 9 },
  { key: "security", name: "Security & Administration", description: "Roles, audit, backups and security controls.", color: "rose", sortOrder: 10 },
  { key: "platform", name: "Branding & Growth", description: "Your brand, domain, marketing and referrals.", color: "rose", sortOrder: 11 },
];
export const CATEGORY_KEY_RE = /^[a-z][a-z0-9_]{1,29}$/;

/** Group items by category in category order; unknown categories go last under "Other". */
export function groupByCategory<T extends { category: string }>(items: T[], categories: Pick<CategoryRecord, "key" | "name" | "sortOrder">[]) {
  const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
  const known = new Set(sorted.map((c) => c.key));
  const groups = sorted.map((c) => ({ key: c.key, name: c.name, items: items.filter((i) => i.category === c.key) }));
  const other = items.filter((i) => !known.has(i.category));
  if (other.length) groups.push({ key: "__other", name: "Other", items: other });
  return groups.filter((g) => g.items.length > 0);
}

export function categoryName(key: string, categories: Pick<CategoryRecord, "key" | "name">[]): string {
  return categories.find((c) => c.key === key)?.name ?? key.replace(/_/g, " ").replace(/^\w/, (m) => m.toUpperCase());
}

export const FEATURE_STATUSES = ["active", "inactive", "coming_soon"] as const;
export type FeatureStatus = (typeof FEATURE_STATUSES)[number];
export const FEATURE_VISIBILITY = ["public", "private"] as const;
export type FeatureVisibility = (typeof FEATURE_VISIBILITY)[number];

export const PACKAGE_STATUSES = ["draft", "published", "archived"] as const;
export type PackageStatus = (typeof PACKAGE_STATUSES)[number];
export const PACKAGE_STATUS_LABELS: Record<PackageStatus, string> = { draft: "Draft", published: "Enabled", archived: "Disabled" };
/** Preset colours; a package can also use any custom #rrggbb colour. */
export const PACKAGE_COLORS = ["slate", "blue", "violet", "amber", "emerald", "rose", "teal", "indigo", "fuchsia", "orange"] as const;
export type PackageColor = (typeof PACKAGE_COLORS)[number];
export const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
export const PACKAGE_VISIBILITY = ["public", "private"] as const;
export type PackageVisibility = (typeof PACKAGE_VISIBILITY)[number];
export const PACKAGE_BADGE_PRESETS = ["Most popular", "Recommended", "Best value", "Enterprise", "New", "Limited offer"];
/** Icons a package can use (lucide names) when no image is uploaded. */
export const PACKAGE_ICON_NAMES = ["Sparkles", "Rocket", "Crown", "Gem", "Star", "Zap", "Shield", "Layers", "Building2", "GraduationCap", "Trophy", "Award"];
/** Uploaded package icons are stored inline; keep them small. */
export const PACKAGE_ICON_MAX_BYTES = 150_000;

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
 * Presets for the ERP modules that exist today: the pages and the API
 * routes that belong ONLY to that module. Used as one-click presets in the
 * feature editor and to seed the catalog -- the live source of truth is
 * each feature's pagePaths / apiPaths. Shared APIs (students, teachers,
 * classes, school settings) are deliberately never listed, so locking one
 * module can't break another one the school does have.
 */
export const MODULE_ROUTES: Record<string, { label: string; paths: string[]; apis: string[] }> = {
  students: { label: "Students", paths: ["/dashboard/students"], apis: [] },
  teachers: { label: "Staff", paths: ["/dashboard/teachers"], apis: [] },
  classes: { label: "Classes", paths: ["/dashboard/classes"], apis: [] },
  parents: { label: "Parents", paths: ["/dashboard/parents"], apis: [] },
  attendance: { label: "Attendance", paths: ["/dashboard/attendance"], apis: ["/api/attendance"] },
  exams: { label: "Exams", paths: ["/dashboard/exams"], apis: ["/api/exams", "/api/scheduled-exams", "/api/results", "/api/exam-change-requests"] },
  homework: { label: "Homework", paths: ["/dashboard/homework"], apis: ["/api/homework"] },
  timetable: { label: "Timetable", paths: ["/dashboard/timetable"], apis: ["/api/timetable", "/api/periods"] },
  materials: { label: "Study Materials", paths: ["/dashboard/study-materials"], apis: ["/api/study-materials"] },
  fees: { label: "Fees", paths: ["/dashboard/fees"], apis: ["/api/fees", "/api/payments/create-order", "/api/payments/verify"] },
  notices: { label: "Notices", paths: ["/dashboard/notices"], apis: ["/api/notices"] },
  chat: { label: "Communication", paths: ["/dashboard/chat"], apis: ["/api/chat"] },
  reports: { label: "Reports", paths: ["/dashboard/reports", "/dashboard/progress"], apis: ["/api/progress"] },
  ai: { label: "AI Assistant", paths: ["/dashboard/ai"], apis: ["/api/ai"] },
  leaderboard: { label: "Leaderboard", paths: ["/dashboard/leaderboard"], apis: ["/api/leaderboard"] },
  roles: { label: "Roles & Permissions", paths: ["/dashboard/roles-permissions"], apis: [] },
  login_activity: { label: "Login Activity", paths: ["/dashboard/login-activity"], apis: [] },
};
export const MODULE_KEYS = Object.keys(MODULE_ROUTES);

/** Pages / APIs a feature may never lock (sign-in, settings, the subscription pages themselves, platform routes). */
export const PROTECTED_PAGE_PREFIXES = ["/dashboard/subscription", "/dashboard/settings", "/dashboard/guide", "/dashboard/report-bug", "/dashboard/my-bugs"];
export const PROTECTED_API_PREFIXES = ["/api/auth", "/api/subscription", "/api/superadmin", "/api/school", "/api/health", "/api/partners", "/api/leads", "/api/bug-reports", "/api/login-logs", "/api/dashboard", "/api/students", "/api/teachers", "/api/classes", "/api/subjects", "/api/parents", "/api/permissions", "/api/roles", "/api/usermaster"];
const underAny = (p: string, list: string[]) => list.some((x) => p === x || p.startsWith(`${x}/`) || x.startsWith(`${p}/`));
/** A dashboard page prefix a feature may lock, e.g. "/dashboard/hostel". */
export function pagePathProblem(p: string): string | null {
  if (!/^\/dashboard\/[a-z0-9][a-z0-9\-/]*$/.test(p) || p.endsWith("/")) return "Use a dashboard path like /dashboard/hostel";
  if (underAny(p, PROTECTED_PAGE_PREFIXES)) return `${p} can't be locked`;
  return null;
}
/** An API prefix a feature may lock, e.g. "/api/hostel". */
export function apiPathProblem(p: string): string | null {
  if (!/^\/api\/[a-z0-9][a-z0-9\-/]*$/.test(p) || p.endsWith("/")) return "Use an API path like /api/hostel";
  if (underAny(p, PROTECTED_API_PREFIXES)) return `${p} is shared by the whole app and can't be locked`;
  return null;
}
/** Does `path` fall under the prefix `prefix`? */
export function underPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** Error code + response header the API sends for a locked feature. */
export const FEATURE_LOCKED_CODE = "FEATURE_LOCKED";
export const FEATURE_LOCKED_HEADER = "x-edunivo-upgrade";
export const UPGRADE_REQUIRED_EVENT = "edunivo:upgrade-required";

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
