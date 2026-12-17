import { NextResponse } from "next/server";
import { ZodError } from "zod";

// Response helpers for every /api/subscription* and
// /api/superadmin/subscriptions/* route.

export function ok<T extends Record<string, unknown>>(body: T, status = 200) {
  return NextResponse.json({ success: true, ...body }, { status });
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ success: false, message, ...extra }, { status });
}

/** An expected, user-facing failure thrown by a service (bad state, not found...). */
export class SubError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export function handleError(err: unknown, fallback = "Something went wrong.") {
  if (err instanceof SubError) return fail(err.message, err.status);
  if (err instanceof ZodError) return fail(err.issues[0]?.message || "Invalid input.", 400);
  if (err && typeof err === "object" && "code" in err && (err as { code?: number }).code === 11000) {
    return fail("That value is already in use.", 409);
  }
  console.error("[subscriptions]", err);
  return fail(fallback, 500);
}

export function pageParams(searchParams: URLSearchParams, defaultLimit = 20) {
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("limit") || String(defaultLimit), 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function pageMeta(total: number, page: number, limit: number) {
  return { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

export const isObjectId = (v: unknown): v is string => typeof v === "string" && /^[a-f\d]{24}$/i.test(v);

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
}

/** The public site origin for links in emails. */
export function siteOrigin(req: Request): string {
  const configured = process.env.PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (configured) return configured;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}
