import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { SubFeature } from "@/models/subscriptions/SubFeature";
import { SubSettings } from "@/models/subscriptions/SubSettings";
import { SubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { underPrefix } from "./options";

// Feature access control, driven entirely by data: every catalog feature
// lists the dashboard pages and API routes it unlocks. A path is locked for
// a school when some feature claims it and none of the school's features
// grants it. Nothing here knows about specific modules, so a module built
// later is gated by creating its feature -- no code change.
//
// Used by /api/subscription/access (sidebar, mobile nav, page gate,
// useFeature) and by src/proxy.ts (server-side API blocking). Both callers
// fail open: any error means "no restriction". Deliberately self-contained
// (models only) so the proxy bundle stays small.

export interface LockedPath {
  path: string;
  featureKey: string;
  featureName: string;
}

export interface AccessMap {
  /** Feature keys the school can use (package + extras + add-ons + core). */
  features: string[];
  lockedPages: LockedPath[];
  lockedApis: LockedPath[];
}

const TTL = 15_000;

// src/proxy.ts and the route handlers are bundled separately, so a plain
// module-level cache would exist twice and a purchase (cleared in the route
// bundle) could stay blocked in the proxy until the TTL ran out. Keeping the
// cache on globalThis makes both share one copy within the server process.
type AccessStore = { cache: Map<string, { at: number; value: AccessMap | null }>; enforced: { at: number; on: boolean } | null };
const store: AccessStore = ((globalThis as { __edunivoAccess?: AccessStore }).__edunivoAccess ??= { cache: new Map(), enforced: null });
const cache = store.cache;

async function enforcementOn(): Promise<boolean> {
  if (store.enforced && Date.now() - store.enforced.at < TTL) return store.enforced.on;
  await connectDB();
  const doc = await SubSettings.findById("global").select("enforceFeatureAccess").lean();
  store.enforced = { at: Date.now(), on: !!doc?.enforceFeatureAccess };
  return store.enforced.on;
}

/** Drop cached access (call after anything that changes what a school owns). */
export function clearAccessCache(schoolId?: string) {
  if (schoolId) cache.delete(String(schoolId));
  else {
    cache.clear();
    store.enforced = null;
  }
}

/**
 * null = no restriction: enforcement is off, the id isn't a school, or the
 * school has no (non-cancelled) subscription in this module -- so existing
 * schools keep working exactly as before until they're put on a package.
 */
export async function accessMap(schoolId: string): Promise<AccessMap | null> {
  if (!Types.ObjectId.isValid(schoolId) || !(await enforcementOn())) return null;
  const hit = cache.get(schoolId);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  const [subscription, licenses] = await Promise.all([
    SubSchoolSubscription.findOne({ schoolId }).select("status featureKeys extraFeatureKeys").lean(),
    SubLicense.find({ schoolId, status: "active", $or: [{ endDate: null }, { endDate: { $gte: new Date() } }] }).select("featureKey").lean(),
  ]);
  let value: AccessMap | null = null;
  if (subscription && subscription.status !== "cancelled") {
    const catalog = await SubFeature.find({}).select("key name isCore pagePaths apiPaths").lean();
    const owned = new Set([
      ...(subscription.featureKeys || []),
      ...(subscription.extraFeatureKeys || []),
      ...licenses.map((l) => l.featureKey),
      ...catalog.filter((f) => f.isCore).map((f) => f.key),
    ]);
    const grantedPages = catalog.filter((f) => owned.has(f.key)).flatMap((f) => f.pagePaths || []);
    const grantedApis = catalog.filter((f) => owned.has(f.key)).flatMap((f) => f.apiPaths || []);
    const lockedPages: LockedPath[] = [];
    const lockedApis: LockedPath[] = [];
    for (const f of catalog) {
      if (owned.has(f.key)) continue;
      for (const p of f.pagePaths || []) {
        if (!grantedPages.includes(p) && !lockedPages.some((l) => l.path === p)) lockedPages.push({ path: p, featureKey: f.key, featureName: f.name });
      }
      for (const p of f.apiPaths || []) {
        if (!grantedApis.includes(p) && !lockedApis.some((l) => l.path === p)) lockedApis.push({ path: p, featureKey: f.key, featureName: f.name });
      }
    }
    value = { features: [...owned], lockedPages, lockedApis };
  }
  cache.set(schoolId, { at: Date.now(), value });
  if (cache.size > 5000) cache.clear();
  return value;
}

/** The locked entry covering `path`, if any (longest matching prefix wins). */
export function lockFor(path: string, locked: LockedPath[]): LockedPath | null {
  let best: LockedPath | null = null;
  for (const l of locked) if (underPrefix(path, l.path) && (!best || l.path.length > best.path.length)) best = l;
  return best;
}
