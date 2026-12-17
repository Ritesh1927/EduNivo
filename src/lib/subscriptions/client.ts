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
// on the page (sidebar, mobile drawer, page gate).
let cache: { at: number; promise: Promise<string[] | null> } | null = null;
const TTL = 60_000;

function invalidateAccess() {
  cache = null;
}

function loadAccess(): Promise<string[] | null> {
  if (cache && Date.now() - cache.at < TTL) return cache.promise;
  const token = getToken();
  if (!token) return Promise.resolve(null);
  const promise = fetch("/api/subscription/access", { headers: { Authorization: `Bearer ${token}` } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j?.data?.modules ?? null) as string[] | null)
    .catch(() => null); // fail open
  cache = { at: Date.now(), promise };
  return promise;
}

/**
 * Dashboard module keys the school's subscription opens, or null = no
 * restriction (enforcement off, not loaded yet, or any error). Consumers
 * treat null as "show everything", so this can only ever hide modules when
 * the Super Admin has deliberately turned enforcement on.
 */
export function useModuleAccess(enabled = true): string[] | null {
  const [modules, setModules] = useState<string[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const run = () => loadAccess().then((m) => alive && setModules(m));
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
  return enabled ? modules : null;
}
