import type { Model } from "mongoose";
import { SubPackage } from "@/models/subscriptions/SubPackage";
import { SubFeature } from "@/models/subscriptions/SubFeature";

// Package-builder helpers.

export function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "package";
}

export async function uniqueSlug(name: string, excludeId?: string): Promise<string> {
  const base = slugify(name);
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const clash = await SubPackage.exists(excludeId ? { slug, _id: { $ne: excludeId } } : { slug });
    if (!clash) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/**
 * Keeps only real catalog keys (in the given order, no duplicates), always
 * includes core features, and pulls in every dependency so a package can't
 * be published with a feature whose prerequisite is missing.
 */
export async function cleanFeatureKeys(keys: string[]): Promise<string[]> {
  const all = await SubFeature.find().select("key dependencies isCore").lean();
  const byKey = new Map(all.map((f) => [f.key, f]));
  const out: string[] = [];
  const add = (k: string) => {
    if (out.includes(k) || !byKey.has(k)) return;
    for (const d of byKey.get(k)!.dependencies || []) add(d);
    out.push(k);
  };
  for (const f of all.filter((x) => x.isCore)) add(f.key);
  for (const k of keys) add(k);
  return out;
}

/**
 * Saves a drag-and-drop order: `ids` become sortOrder 1..n. Ids that aren't
 * valid ObjectIds are ignored; documents not listed keep their order.
 */
export async function applyOrder(model: Model<any>, ids: string[]): Promise<number> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const valid = [...new Set(ids)].filter((id) => /^[a-f\d]{24}$/i.test(id));
  if (!valid.length) return 0;
  const res = await model.bulkWrite(valid.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder: i + 1 } } } })));
  return res.matchedCount;
}
