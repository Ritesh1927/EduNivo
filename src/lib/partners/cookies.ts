import crypto from "crypto";
import type { NextResponse } from "next/server";

// First-party cookies for referral tracking: the referral code (kept for
// the referral window, never past the code's expiry) and an anonymous
// visitor id used only to count unique visitors.

export const REF_COOKIE = "edunivo_ref";
export const VISITOR_COOKIE = "edunivo_vid";

export function readCookie(req: Request, name: string): string {
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return "";
}

const secure = (req: Request) => (req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "")) === "https";

/** The visitor id from the cookie, or a new one (set on the response by the caller). */
export function visitorId(req: Request): { id: string; isNew: boolean } {
  const existing = readCookie(req, VISITOR_COOKIE);
  if (/^[a-f\d-]{36}$/i.test(existing)) return { id: existing, isNew: false };
  return { id: crypto.randomUUID(), isNew: true };
}

export function setVisitorCookie(res: NextResponse, req: Request, id: string) {
  res.cookies.set(VISITOR_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: secure(req), path: "/", maxAge: 365 * 86_400 });
}

export function setRefCookie(res: NextResponse, req: Request, code: string, until: Date) {
  const maxAge = Math.max(0, Math.floor((until.getTime() - Date.now()) / 1000));
  res.cookies.set(REF_COOKIE, code, { httpOnly: true, sameSite: "lax", secure: secure(req), path: "/", maxAge });
}

export function clearRefCookie(res: NextResponse) {
  res.cookies.set(REF_COOKIE, "", { path: "/", maxAge: 0 });
}
