// Client-side record shapes returned by the subscription APIs.

export type { CategoryRecord } from "@/lib/subscriptions/options";

export interface FeatureRecord {
  _id: string;
  key: string;
  name: string;
  description: string;
  highlights: string[];
  category: string;
  icon: string;
  defaultPrice: number;
  monthlyPrice: number;
  yearlyPrice: number;
  status: "active" | "inactive" | "coming_soon";
  visibility: "public" | "private";
  dependencies: string[];
  /** Dashboard pages this feature unlocks (prefixes, e.g. /dashboard/hostel). */
  pagePaths: string[];
  /** API routes this feature unlocks (prefixes, e.g. /api/hostel). */
  apiPaths: string[];
  isCore: boolean;
  sortOrder: number;
  packages?: string[];
  activeLicenses?: number;
}

export interface PackageRecord {
  _id: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  /** A preset name (blue, violet...) or a custom #rrggbb. */
  color: string;
  highlights: string[];
  badge: string;
  icon: string;
  /** Uploaded icon as a data URL; takes precedence over `icon`. */
  iconImage: string;
  ctaLabel: string;
  notes: string;
  visibility: "public" | "private";
  monthlyPrice: number;
  yearlyPrice: number;
  featureKeys: string[];
  status: "draft" | "published" | "archived";
  isPopular: boolean;
  sortOrder: number;
  publishedAt: string | null;
  schools?: number;
  updatedAt?: string;
}

export interface SubscriptionRecord {
  _id: string;
  schoolId: string;
  schoolName: string;
  packageId: string;
  packageName: string;
  billingCycle: string;
  months: number;
  originalPrice: number;
  negotiatedPrice: number;
  discountAmount: number;
  discountPercent: number;
  startDate: string;
  renewalDate: string;
  status: string;
  effectiveStatus: string;
  daysLeft: number | null;
  paymentStatus: string;
  featureKeys: string[];
  extraFeatureKeys: string[];
  autoRenew: boolean;
  notes: string;
  assignedByName: string;
}

export interface OrderItem {
  featureKey: string;
  name: string;
  billingCycle: string;
  unitPrice: number;
}

export interface OrderRecord {
  _id: string;
  orderNo: string;
  kind: "addon" | "invoice";
  schoolId: string;
  schoolName: string;
  schoolEmail: string;
  items: OrderItem[];
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  total: number;
  status: string;
  gateway: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string;
  timeline: { status: string; at: string; by?: string; note: string }[];
  placedByName: string;
  activatedAt: string | null;
  cancelReason: string;
  lastError: string;
  createdAt: string;
}

export interface PaymentRecord {
  _id: string;
  txnNo: string;
  schoolId: string;
  schoolName: string;
  purpose: "addon" | "subscription" | "renewal";
  orderNo: string;
  invoiceId: string | null;
  invoiceNo: string;
  amount: number;
  method: string;
  reference: string;
  gatewayPaymentId: string | null;
  status: "captured" | "refunded";
  verifiedBy: string;
  recordedByName: string;
  paidAt: string;
}

export interface InvoiceLine {
  description: string;
  detail: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface InvoiceRecord {
  _id: string;
  invoiceNo: string;
  kind: "subscription" | "renewal" | "addon";
  schoolId: string;
  billTo: { name: string; email: string; phone: string; address: string };
  seller: { name: string; legalName: string; address: string; gstin: string; email: string; phone: string };
  lines: InvoiceLine[];
  subtotal: number;
  discount: number;
  taxPercent: number;
  taxAmount: number;
  total: number;
  status: "paid" | "due" | "void";
  issuedAt: string;
  dueDate: string | null;
  paidAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  notes: string;
  taxLabel?: string;
}

export interface LicenseRecord {
  _id: string;
  licenseNo: string;
  schoolId: string;
  schoolName: string;
  featureKey: string;
  featureName: string;
  source: "addon" | "manual";
  billingCycle: string;
  price: number;
  startDate: string;
  endDate: string | null;
  status: "active" | "expired" | "revoked" | "refunded";
  orderNo: string;
  transactionNo: string;
  invoiceId: string | null;
  invoiceNo: string;
  note: string;
  createdByName: string;
  createdAt: string;
}

export interface NotificationRecord {
  _id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export interface UpgradeRequestRecord {
  _id: string;
  schoolId: string;
  schoolName: string;
  fromPackageName: string;
  toPackageId: string;
  toPackageName: string;
  billingCycle: "monthly" | "yearly";
  message: string;
  requestedByName: string;
  status: "open" | "done" | "declined";
  handledByName: string;
  handledAt: string | null;
  createdAt: string;
}
