import { NextResponse } from "next/server";
import { ZodError } from "zod";

// Small response helpers shared by every Partner Program route, so each
// route reads as validation + one service call.

export function ok<T extends Record<string, unknown>>(body: T, status = 200) {
  return NextResponse.json({ success: true, ...body }, { status });
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ success: false, message, ...extra }, { status });
}

/** Thrown by services for an expected, user-facing failure (bad state, not found...). */
export class PartnerError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Turns anything a route throws into a JSON error response. */
export function handleError(err: unknown, fallback = "Something went wrong.") {
  if (err instanceof PartnerError) return fail(err.message, err.status);
  if (err instanceof ZodError) return fail(err.issues[0]?.message || "Invalid input.", 400);
  if (err && typeof err === "object" && "code" in err && (err as { code?: number }).code === 11000) {
    return fail("That value is already in use.", 409);
  }
  console.error("[partners]", err);
  return fail(fallback, 500);
}

/** Server-side pagination params: ?page=1&limit=20 (limit capped at 100). */
export function pageParams(searchParams: URLSearchParams, defaultLimit = 20) {
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("limit") || String(defaultLimit), 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function pageMeta(total: number, page: number, limit: number) {
  return { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

/** The public site origin for links in emails and referral URLs. */
export function siteOrigin(req: Request): string {
  const configured = process.env.PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (configured) return configured;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

export const isObjectId = (v: unknown): v is string => typeof v === "string" && /^[a-f\d]{24}$/i.test(v);
