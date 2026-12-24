"use client";

import { useEffect, useState } from "react";
import { getToken } from "@/contexts/AuthContext";
import { SUBSCRIPTION_CHANGED_EVENT } from "./options";

// Browser helpers for the school side of the subscription module.

/** Authenticated JSON request to /api/subscription/* as the signed-in school user. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each caller types what it reads
export async function schoolRequest<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  if (!token) throw new Error("Your session has expired. Please sign in again.");
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${token}`, ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new Error("Could not reach the server. Please check your connection and try again.");
  }
  const json = await res.json().catch(() => ({}) as Record<string, unknown>);
  if (!res.ok || json.success === false) throw new Error((json.message as string) || "Something went wrong.");
  return json as T;
}

/** Tell the sidebar, mobile menu and page gate to re-check access (after a purchase). */
export function announceSubscriptionChange() {
  invalidateAccess();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SUBSCRIPTION_CHANGED_EVENT));
}

// One shared, cached fetch of /api/subscription/access for every consumer
// on the page (sidebar, mobile drawer, page gate, useFeature).

export interface LockedPage {
  path: string;
  featureKey: string;
  featureName: string;
}
/** null = no restriction (enforcement off, not on a package, not loaded, or any error). */
export type SubscriptionAccess = { features: string[]; lockedPages: LockedPage[] } | null;

let cache: { at: number; promise: Promise<SubscriptionAccess> } | null = null;
const TTL = 60_000;

function invalidateAccess() {
  cache = null;
}

function loadAccess(): Promise<SubscriptionAccess> {
  if (cache && Date.now() - cache.at < TTL) return cache.promise;
  const token = getToken();
  if (!token) return Promise.resolve(null);
  const promise = fetch("/api/subscription/access", { headers: { Authorization: `Bearer ${token}` } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const d = j?.data;
      return d && Array.isArray(d.features) && Array.isArray(d.lockedPages) ? { features: d.features as string[], lockedPages: d.lockedPages as LockedPage[] } : null;
    })
    .catch(() => null); // fail open
  cache = { at: Date.now(), promise };
  return promise;
}

/** Roles whose dashboard follows the school's subscription. */
export function followsSubscription(role: string | undefined): boolean {
  return role === "schooladmin" || role === "teacher" || role === "parent" || role === "student";
}

/**
 * What the school's subscription unlocks, or null = no restriction.
 * Consumers treat null as "show everything", so this can only ever hide
 * things when the Super Admin has deliberately turned enforcement on.
 */
export function useSubscriptionAccess(enabled = true): SubscriptionAccess {
  const [access, setAccess] = useState<SubscriptionAccess>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const run = () => loadAccess().then((a) => alive && setAccess(a));
    run();
    const onChange = () => {
      invalidateAccess();
      run();
    };
    window.addEventListener(SUBSCRIPTION_CHANGED_EVENT, onChange);
    return () => {
      alive = false;
      window.removeEventListener(SUBSCRIPTION_CHANGED_EVENT, onChange);
    };
  }, [enabled]);
  return enabled ? access : null;
}

/** The lock covering a dashboard path (longest prefix wins), or null. */
export function lockedPageFor(path: string, access: SubscriptionAccess): LockedPage | null {
  if (!access) return null;
  let best: LockedPage | null = null;
  for (const l of access.lockedPages) {
    if ((path === l.path || path.startsWith(`${l.path}/`)) && (!best || l.path.length > best.path.length)) best = l;
  }
  return best;
}

/**
 * Is a catalog feature available to this school? true while loading and
 * whenever there's no restriction, so buttons never flicker out by default.
 * Use it (or <FeatureGuard>) to hide buttons for features a plan lacks.
 */
export function useFeature(featureKey: string): boolean {
  const access = useSubscriptionAccess(true);
  return !access || access.features.includes(featureKey);
}
