"use client";

// Partner Portal session + API client. A third, fully separate auth track:
// never mixed with the school (AuthContext) or Super Admin sessions.

const TOKEN_KEY = "edunivo_partner_token";
/** Fired by portal pages when unread notifications change, so the header badge refreshes. */
export const PARTNER_UNREAD_EVENT = "edunivo:partner-unread";
const USER_KEY = "edunivo_partner_user";

export interface PartnerUser {
  id: string;
  name: string;
  email: string;
  mustChangePassword: boolean;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function getPartnerToken(): string | null {
  return storage()?.getItem(TOKEN_KEY) ?? null;
}

export function getPartnerUser(): PartnerUser | null {
  try {
    const raw = storage()?.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as PartnerUser) : null;
  } catch {
    return null;
  }
}

export function setPartnerSession(token: string, user: PartnerUser) {
  storage()?.setItem(TOKEN_KEY, token);
  storage()?.setItem(USER_KEY, JSON.stringify(user));
}

export function updatePartnerUser(patch: Partial<PartnerUser>) {
  const user = getPartnerUser();
  if (user) storage()?.setItem(USER_KEY, JSON.stringify({ ...user, ...patch }));
}

export function clearPartnerSession() {
  storage()?.removeItem(TOKEN_KEY);
  storage()?.removeItem(USER_KEY);
}

/** Authenticated request to /api/partners/*; on an expired session, signs out and goes to the login page. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- route payloads vary; callers type what they read
export async function partnerRequest<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getPartnerToken();
  if (!token) {
    window.location.replace("/partner/login");
    throw new Error("Please sign in.");
  }
  const res = await fetch(`/api${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) {
    clearPartnerSession();
    window.location.replace("/partner/login?expired=1");
    throw new Error(json.message || "Your session has expired.");
  }
  if (res.status === 403 && json.code === "PASSWORD_CHANGE_REQUIRED") {
    updatePartnerUser({ mustChangePassword: true });
    window.location.replace("/partner/set-password");
    throw new Error(json.message || "Set your own password to continue.");
  }
  if (!res.ok || json.success === false) throw new Error(json.message || "Something went wrong.");
  return json as T;
}
