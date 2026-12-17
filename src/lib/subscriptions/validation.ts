import { z } from "zod";
import {
  ADDON_CYCLES, FEATURE_CATEGORIES, FEATURE_KEY_RE, FEATURE_STATUSES, FEATURE_VISIBILITY, MODULE_KEYS, PACKAGE_COLORS, PACKAGE_STATUSES,
  PAYMENT_METHODS, SUBSCRIPTION_CYCLES, SUBSCRIPTION_STATUSES, SUB_PAYMENT_STATUSES,
} from "./options";

// Request validation for the subscription module (zod v4).

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);
const money = z.coerce.number({ message: "Enter an amount." }).min(0, "Amount can't be negative.").max(10_000_000, "That amount is too large.");
const optionalDate = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => (v ? new Date(v) : null))
  .refine((d) => d === null || !Number.isNaN(d.getTime()), "Enter a valid date.");

export const featureSchema = z.object({
  key: z.string().trim().toLowerCase().regex(FEATURE_KEY_RE, "Use lowercase letters, numbers and underscores (e.g. hostel_mess)."),
  name: text(60).min(2, "Enter a feature name."),
  description: text(300).default(""),
  highlights: z.array(text(80)).max(8, "Up to 8 highlights.").default([]).transform((a) => a.filter(Boolean)),
  category: z.enum(FEATURE_CATEGORIES),
  icon: text(40).default("Sparkles"),
  defaultPrice: money.default(0),
  monthlyPrice: money,
  yearlyPrice: money,
  status: z.enum(FEATURE_STATUSES).default("active"),
  visibility: z.enum(FEATURE_VISIBILITY).default("public"),
  dependencies: z.array(z.string()).max(10).default([]),
  moduleKeys: z.array(z.enum(MODULE_KEYS as [string, ...string[]])).default([]),
  isCore: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});
export const featureUpdateSchema = featureSchema.omit({ key: true }).partial();

export const packageSchema = z.object({
  name: text(40).min(2, "Enter a package name."),
  tagline: text(80).default(""),
  description: text(400).default(""),
  color: z.enum(PACKAGE_COLORS).default("blue"),
  monthlyPrice: money,
  yearlyPrice: money,
  featureKeys: z.array(z.string()).max(200).default([]),
  status: z.enum(PACKAGE_STATUSES).default("draft"),
  isPopular: z.boolean().default(false),
  maxUsers: z.union([z.coerce.number().int().min(1).max(1_000_000), z.null()]).default(null),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});
export const packageUpdateSchema = packageSchema.partial();

export const schoolPricingSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("package"),
    schoolId: z.string().regex(/^[a-f\d]{24}$/i, "Choose a school."),
    packageId: z.string().regex(/^[a-f\d]{24}$/i, "Choose a package."),
    monthlyPrice: money,
    yearlyPrice: money,
    validUntil: optionalDate,
    notes: text(300).default(""),
  }),
  z.object({
    type: z.literal("feature"),
    schoolId: z.string().regex(/^[a-f\d]{24}$/i, "Choose a school."),
    featureKey: z.string().min(1, "Choose a feature."),
    monthlyPrice: money,
    yearlyPrice: money,
    defaultPrice: money.default(0),
    validUntil: optionalDate,
    notes: text(300).default(""),
  }),
]);

export const assignSchema = z
  .object({
    packageId: z.string().regex(/^[a-f\d]{24}$/i, "Choose a package."),
    billingCycle: z.enum(SUBSCRIPTION_CYCLES),
    months: z.coerce.number().int().min(1, "At least 1 month.").max(60, "At most 60 months.").optional(),
    negotiatedPrice: money,
    startDate: z.string().min(1, "Choose a start date."),
    status: z.enum(["trial", "active"]).default("active"),
    paymentStatus: z.enum(["paid", "pending"]).default("pending"),
    paymentMethod: z.enum(PAYMENT_METHODS).default("bank_transfer"),
    paymentReference: text(80).default(""),
    createInvoice: z.boolean().default(true),
    autoRenew: z.boolean().default(false),
    notes: text(500).default(""),
  })
  .refine((v) => v.billingCycle !== "custom" || !!v.months, { message: "Enter the number of months.", path: ["months"] })
  .refine((v) => !Number.isNaN(new Date(v.startDate).getTime()), { message: "Enter a valid start date.", path: ["startDate"] })
  .refine((v) => v.paymentStatus !== "paid" || v.paymentMethod !== "razorpay", { message: "Choose how the school paid.", path: ["paymentMethod"] });

export const subscriptionActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("renew"),
    price: money.optional(),
    paymentStatus: z.enum(["paid", "pending"]).default("pending"),
    paymentMethod: z.enum(PAYMENT_METHODS).default("bank_transfer"),
    paymentReference: text(80).default(""),
    createInvoice: z.boolean().default(true),
  }),
  z.object({ action: z.literal("status"), status: z.enum(SUBSCRIPTION_STATUSES), note: text(300).default("") }),
  z.object({ action: z.literal("payment_status"), paymentStatus: z.enum(SUB_PAYMENT_STATUSES) }),
  z.object({ action: z.literal("features"), extraFeatureKeys: z.array(z.string()).max(100) }),
  z.object({ action: z.literal("details"), renewalDate: z.string().optional(), autoRenew: z.boolean().optional(), notes: text(500).optional() }),
]);

export const grantLicenseSchema = z.object({
  featureKey: z.string().min(1, "Choose a feature."),
  endDate: optionalDate,
  note: text(300).default(""),
});

export const licenseActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("revoke"), reason: text(300).min(3, "Give a short reason.") }),
  z.object({ action: z.literal("extend"), endDate: z.union([z.string(), z.null()]) }),
  z.object({ action: z.literal("reactivate") }),
]);

export const orderActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mark_paid"), method: z.enum(PAYMENT_METHODS).exclude(["razorpay"]), reference: text(80).min(2, "Enter the payment reference.") }),
  z.object({ action: z.literal("activate") }),
  z.object({ action: z.literal("cancel"), reason: text(300).min(3, "Give a short reason.") }),
  z.object({ action: z.literal("refund"), reason: text(300).min(3, "Give a short reason.") }),
]);

export const invoiceActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mark_paid"), method: z.enum(PAYMENT_METHODS).exclude(["razorpay"]), reference: text(80).min(2, "Enter the payment reference.") }),
  z.object({ action: z.literal("void"), reason: text(300).min(3, "Give a short reason.") }),
]);

export const checkoutSchema = z.object({
  items: z
    .array(z.object({ featureKey: z.string().min(1), cycle: z.enum(ADDON_CYCLES) }))
    .min(1, "Your cart is empty.")
    .max(30, "Too many items in one order."),
});

export const verifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export const settingsSchema = z.object({
  enforceFeatureAccess: z.boolean(),
  allowAddonPurchase: z.boolean(),
  taxPercent: z.coerce.number().min(0, "Tax can't be negative.").max(50, "Tax looks too high."),
  taxLabel: text(20).min(1, "Enter a tax label."),
  invoicePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, "2-8 letters or numbers."),
  paymentTermsDays: z.coerce.number().int().min(0).max(120),
  renewalWindowDays: z.coerce.number().int().min(0).max(90),
  seller: z.object({
    name: text(80).min(2, "Enter the business name."),
    legalName: text(120).default(""),
    address: text(300).default(""),
    gstin: z.string().trim().toUpperCase().refine((v) => !v || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v), "Enter a valid 15-character GSTIN.").default(""),
    email: z.union([z.literal(""), z.email("Enter a valid email.")]).default(""),
    phone: text(20).default(""),
  }),
  invoiceFooter: text(400).default(""),
});
