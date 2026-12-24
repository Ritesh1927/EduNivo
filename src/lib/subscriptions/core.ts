import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { BRAND } from "@/components/marketing/content";
import { SubSettings, type ISubSettings } from "@/models/subscriptions/SubSettings";
import { SubCounter } from "@/models/subscriptions/SubCounter";
import { SubAuditLog } from "@/models/subscriptions/SubAuditLog";
import { SubHistory } from "@/models/subscriptions/SubHistory";
import { SubNotification } from "@/models/subscriptions/SubNotification";
import { SubFeature, type ISubFeature } from "@/models/subscriptions/SubFeature";
import { SubPackage } from "@/models/subscriptions/SubPackage";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { SubSchoolSubscription, type ISubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";
import { SubFeaturePricing } from "@/models/subscriptions/SubFeaturePricing";
import { SubCategory } from "@/models/subscriptions/SubCategory";
import { clearAccessCache } from "./access";
import { CATALOG_VERSION, SEED_FEATURES, SEED_PACKAGES } from "./catalogSeed";
import { DEFAULT_CATEGORIES, MODULE_ROUTES, daysUntil, roundMoney, type AddonCycle } from "./options";
import type { Actor } from "./auth";

// Shared services for the subscription module: settings, numbering, audit,
// history, notifications, the catalog seed, license expiry and a school's
// effective feature access.

// ---- Settings ---------------------------------------------------------------

export type SettingsData = Pick<
  ISubSettings,
  "enforceFeatureAccess" | "allowAddonPurchase" | "taxPercent" | "taxLabel" | "invoicePrefix" | "paymentTermsDays" | "renewalWindowDays" | "seller" | "invoiceFooter" | "updatedByName" | "updatedAt"
>;

const DEFAULT_SELLER = { name: BRAND.name, legalName: BRAND.legalEntity, address: BRAND.address, gstin: BRAND.gstin, email: BRAND.email, phone: BRAND.phone };

let settingsCache: { at: number; value: SettingsData } | null = null;
const SETTINGS_TTL = 30_000;

export async function getSubSettings(fresh = false): Promise<SettingsData> {
  if (!fresh && settingsCache && Date.now() - settingsCache.at < SETTINGS_TTL) return settingsCache.value;
  await connectDB();
  const doc = await SubSettings.findOneAndUpdate({ _id: "global" }, { $setOnInsert: { _id: "global" } }, { upsert: true, returnDocument: "after" }).lean();
  const value: SettingsData = {
    enforceFeatureAccess: !!doc?.enforceFeatureAccess,
    allowAddonPurchase: doc?.allowAddonPurchase !== false,
    taxPercent: doc?.taxPercent ?? 18,
    taxLabel: doc?.taxLabel || "GST",
    invoicePrefix: doc?.invoicePrefix || "EDU",
    paymentTermsDays: doc?.paymentTermsDays ?? 15,
    renewalWindowDays: doc?.renewalWindowDays ?? 15,
    seller: { ...DEFAULT_SELLER, ...Object.fromEntries(Object.entries(doc?.seller || {}).filter(([, v]) => v)) },
    invoiceFooter: doc?.invoiceFooter || "",
    updatedByName: doc?.updatedByName || "",
    updatedAt: doc?.updatedAt as Date,
  };
  settingsCache = { at: Date.now(), value };
  return value;
}

export function clearSettingsCache() {
  settingsCache = null;
}

// ---- Numbering --------------------------------------------------------------

/** "ORD-2026-0001". Atomic per prefix and year. */
export async function nextNo(prefix: string): Promise<string> {
  const year = new Date().getFullYear();
  const c = await SubCounter.findOneAndUpdate({ _id: `${prefix}-${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  return `${prefix}-${year}-${String(c.seq).padStart(4, "0")}`;
}

export async function nextInvoiceNo(): Promise<string> {
  const { invoicePrefix } = await getSubSettings();
  return nextNo(`${invoicePrefix || "EDU"}-INV`);
}

// ---- Audit, history, notifications (fire-and-forget) -----------------------

export async function audit(actor: { id: string; name: string; role: Actor["role"] | "system"; ip?: string } | null, action: string, entity: string, entityId: string, summary: string, meta: Record<string, unknown> = {}) {
  try {
    await SubAuditLog.create({
      actorId: actor?.id || "",
      actorName: actor?.name || "System",
      actorRole: actor?.role || "system",
      action,
      entity,
      entityId,
      summary,
      meta,
      ip: actor?.ip || "",
    });
  } catch (err) {
    console.error("[subscriptions] audit failed", err);
  }
}

export async function history(schoolId: string | Types.ObjectId, action: string, summary: string, by: { name: string; role: "superadmin" | "schooladmin" | "system" }, meta: Record<string, unknown> = {}) {
  // Every ownership change (assign, renew, add-on, licence, refund...) is
  // recorded here, so this is the one place the access cache must reset.
  clearAccessCache(String(schoolId));
  try {
    await SubHistory.create({ schoolId, action, summary, byName: by.name, byRole: by.role, meta });
  } catch (err) {
    console.error("[subscriptions] history failed", err);
  }
}

export async function notifySchool(schoolId: string | Types.ObjectId, n: { type: string; title: string; body?: string; link?: string }) {
  try {
    await SubNotification.create({ audience: "school", schoolId, type: n.type, title: n.title, body: n.body ?? "", link: n.link ?? "" });
  } catch (err) {
    console.error("[subscriptions] notifySchool failed", err);
  }
}

export async function notifySubAdmins(n: { type: string; title: string; body?: string; link?: string; schoolId?: string | Types.ObjectId }) {
  try {
    await SubNotification.create({ audience: "admin", schoolId: n.schoolId ?? null, type: n.type, title: n.title, body: n.body ?? "", link: n.link ?? "" });
  } catch (err) {
    console.error("[subscriptions] notifySubAdmins failed", err);
  }
}

// ---- Catalog seed -----------------------------------------------------------

let seeded = false;

const seedFeatureDoc = (f: (typeof SEED_FEATURES)[number], i: number) => ({
  ...f,
  dependencies: f.dependencies ?? [],
  pagePaths: f.pagePaths ?? [],
  apiPaths: f.apiPaths ?? [],
  moduleKeys: [],
  isCore: !!f.isCore,
  status: f.status ?? "active",
  visibility: "public" as const,
  sortOrder: i + 1,
});
const seedPackageDoc = (p: (typeof SEED_PACKAGES)[number]) => ({
  ...p,
  iconImage: "",
  notes: "",
  visibility: "public" as const,
  status: "published" as const,
  publishedAt: new Date(),
  maxUsers: null,
});
/** Never edited since it was seeded (createdAt === updatedAt). */
const untouched = { $expr: { $eq: ["$createdAt", "$updatedAt"] } };

/**
 * Seeds the default categories, catalog and packages into an empty module,
 * and upgrades an older seed (catalogVersion) additively: new categories
 * and features are inserted, and seed features/packages the Super Admin has
 * never edited are refreshed to the current templates. Anything edited is
 * left exactly as it is.
 */
export async function ensureCatalog(): Promise<void> {
  if (seeded) return;
  await connectDB();
  const settings = await SubSettings.findOneAndUpdate({ _id: "global" }, { $setOnInsert: { _id: "global" } }, { upsert: true, returnDocument: "after" }).lean();
  if ((settings?.catalogVersion ?? 0) >= CATALOG_VERSION) {
    seeded = true;
    return;
  }
  const [features, packages] = await Promise.all([SubFeature.estimatedDocumentCount(), SubPackage.estimatedDocumentCount()]);

  await SubCategory.bulkWrite(DEFAULT_CATEGORIES.map((c) => ({ updateOne: { filter: { key: c.key }, update: { $setOnInsert: c }, upsert: true } })));
  await SubFeature.bulkWrite(SEED_FEATURES.map((f, i) => ({ updateOne: { filter: { key: f.key }, update: { $setOnInsert: seedFeatureDoc(f, i) }, upsert: true } })));

  if (features > 0) {
    // Upgrading a v1 catalog: refresh untouched seed features; give edited ones paths from their old module presets.
    await SubFeature.bulkWrite(
      SEED_FEATURES.map((f, i) => {
        const { key, ...rest } = seedFeatureDoc(f, i);
        // timestamps: false keeps them "untouched" for the next catalog version.
        return { updateOne: { filter: { key, ...untouched }, update: { $set: rest }, timestamps: false } };
      }),
    );
    const legacy = await SubFeature.find({ moduleKeys: { $ne: [] }, pagePaths: { $size: 0 } }).select("moduleKeys").lean();
    for (const f of legacy) {
      const keys = (f.moduleKeys || []).filter((k) => MODULE_ROUTES[k]);
      await SubFeature.updateOne(
        { _id: f._id },
        { $set: { pagePaths: keys.flatMap((k) => MODULE_ROUTES[k].paths), apiPaths: keys.flatMap((k) => MODULE_ROUTES[k].apis) } },
        { timestamps: false },
      );
    }
  }
  if (packages === 0) {
    await SubPackage.bulkWrite(SEED_PACKAGES.map((p) => ({ updateOne: { filter: { slug: p.slug }, update: { $setOnInsert: seedPackageDoc(p) }, upsert: true } })));
  } else {
    await SubPackage.bulkWrite(
      SEED_PACKAGES.map((p) => {
        const { slug, ...rest } = seedPackageDoc(p);
        return { updateOne: { filter: { slug, ...untouched }, update: { $set: rest }, timestamps: false } };
      }),
    );
  }
  await SubSettings.updateOne({ _id: "global" }, { $set: { catalogVersion: CATALOG_VERSION } });
  seeded = true;
}

/** Feature categories in display order (seeding first if needed). */
export async function listCategories() {
  await ensureCatalog();
  return SubCategory.find().sort({ sortOrder: 1, name: 1 }).lean();
}

// ---- License expiry ---------------------------------------------------------

let lastExpirySweep = 0;

/** Marks licenses past their end date as expired. Cheap; runs at most once a minute per server. */
export async function sweepExpiredLicenses(force = false): Promise<void> {
  if (!force && Date.now() - lastExpirySweep < 60_000) return;
  lastExpirySweep = Date.now();
  try {
    await SubLicense.updateMany({ status: "active", endDate: { $ne: null, $lt: new Date() } }, { $set: { status: "expired" } });
  } catch (err) {
    console.error("[subscriptions] license sweep failed", err);
  }
}

// ---- Subscription state ----------------------------------------------------

/** The status a school sees: an active plan past its renewal date reads as expired. */
export function effectiveSubStatus(sub: Pick<ISubSchoolSubscription, "status" | "renewalDate">): ISubSchoolSubscription["status"] {
  if ((sub.status === "active" || sub.status === "trial") && sub.renewalDate && new Date(sub.renewalDate).getTime() < Date.now()) return "expired";
  return sub.status;
}

export function subscriptionView(sub: ISubSchoolSubscription | (Record<string, unknown> & Pick<ISubSchoolSubscription, "status" | "renewalDate">)) {
  const plain = "toObject" in sub && typeof sub.toObject === "function" ? sub.toObject() : sub;
  return { ...plain, effectiveStatus: effectiveSubStatus(sub), daysLeft: daysUntil(sub.renewalDate) };
}

// ---- Pricing ---------------------------------------------------------------

export function cyclePrice(p: { monthlyPrice: number; yearlyPrice: number; defaultPrice?: number }, cycle: AddonCycle): number {
  if (cycle === "yearly") return roundMoney(p.yearlyPrice);
  if (cycle === "lifetime") return roundMoney(p.defaultPrice || 0);
  return roundMoney(p.monthlyPrice);
}

/** Add-on prices for one school: the school's negotiated price where one exists and is still valid, else the catalog price. */
export async function featurePricesFor(schoolId: string, features: Pick<ISubFeature, "key" | "monthlyPrice" | "yearlyPrice" | "defaultPrice">[]) {
  const overrides = await SubFeaturePricing.find({ schoolId, featureKey: { $in: features.map((f) => f.key) } }).lean();
  const now = Date.now();
  const byKey = new Map(overrides.filter((o) => !o.validUntil || new Date(o.validUntil).getTime() >= now).map((o) => [o.featureKey, o]));
  return new Map(
    features.map((f) => {
      const o = byKey.get(f.key);
      return [
        f.key,
        o
          ? { monthlyPrice: o.monthlyPrice, yearlyPrice: o.yearlyPrice, defaultPrice: o.defaultPrice || f.defaultPrice, custom: true, list: { monthlyPrice: f.monthlyPrice, yearlyPrice: f.yearlyPrice, defaultPrice: f.defaultPrice } }
          : { monthlyPrice: f.monthlyPrice, yearlyPrice: f.yearlyPrice, defaultPrice: f.defaultPrice, custom: false, list: null },
      ] as const;
    }),
  );
}

// ---- Effective access -------------------------------------------------------

export interface SchoolAccess {
  subscription: ISubSchoolSubscription | null;
  /** Package + extra + active add-on license keys. */
  featureKeys: string[];
  /** Feature keys that come from active add-on licenses. */
  addonKeys: string[];
}

export async function schoolAccess(schoolId: string): Promise<SchoolAccess> {
  await sweepExpiredLicenses();
  const [subscription, licenses] = await Promise.all([
    SubSchoolSubscription.findOne({ schoolId }),
    SubLicense.find({ schoolId, status: "active" }).select("featureKey endDate").lean(),
  ]);
  const now = Date.now();
  const addonKeys = [...new Set(licenses.filter((l) => !l.endDate || new Date(l.endDate).getTime() >= now).map((l) => l.featureKey))];
  const keys = new Set<string>([...(subscription?.featureKeys || []), ...(subscription?.extraFeatureKeys || []), ...addonKeys]);
  return { subscription, featureKeys: [...keys], addonKeys };
}
