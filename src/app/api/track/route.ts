import crypto from "crypto";
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getAuthUser } from "@/lib/auth-server";
import { readCookie, setVisitorCookie, visitorId } from "@/lib/partners/cookies";
import { MAX_PAGES_PER_VISIT, VISIT_IDLE_MINUTES, areaOf } from "@/lib/visits/shared";
import { classifySource, cleanPath, geoFrom, isAutomatedAgent, isSameOrigin, isUntrackedPath, overLimit, parseDevice, trackingEnabled, visitorIp } from "@/lib/visits/server";
import { SiteVisit } from "@/models/SiteVisit";

// POST /api/track -- one call per page view ({t:"view"}) from VisitTracker on
// every page of the website and the app, plus a {t:"leave"} beacon when the
// tab is hidden so single-page visits still get a duration. No auth needed;
// a dashboard token, when sent, tags the visit with the signed-in account.
//
// Always answers 204 with no body, even when nothing is recorded: tracking
// must never surface an error to a visitor or slow a page down.
//
// A visit is identified by the rolling edunivo_vs cookie (expires after
// VISIT_IDLE_MINUTES without activity, shared by every tab), the visitor by
// the long-lived edunivo_vid cookie that partner referral tracking also uses.

const VISIT_COOKIE = "edunivo_vs";
const UUID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const SCHOOL_ROLES = new Set(["schooladmin", "teacher", "parent"]);

// Lengths are clipped when stored rather than validated here, so one odd
// value (a long language tag, say) never costs the whole page view. The
// body itself is capped at 8 KB below.
const text = z.string().optional();
const bodySchema = z.object({
  t: z.enum(["view", "leave"]).default("view"),
  p: z.string().min(1),
  r: text,
  u: z.object({ source: text, medium: text, campaign: text, term: text, content: text }).optional(),
  ref: text,
  sc: text,
  l: text,
  tz: text,
  pwa: z.boolean().optional(),
  mt: z.number().optional(),
});

const noContent = () => new NextResponse(null, { status: 204 });
const clip = (s: string | undefined, max: number) => (s ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);

export async function POST(req: Request) {
  if (!trackingEnabled() || !isSameOrigin(req)) return noContent();
  const ua = req.headers.get("user-agent") || "";
  if (isAutomatedAgent(ua)) return noContent();

  // sendBeacon posts text/plain, fetch posts JSON: parse the raw text either way.
  const raw = await req.text().catch(() => "");
  if (!raw || raw.length > 8_000) return noContent();
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return noContent();
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return noContent();
  const body = parsed.data;

  const path = cleanPath(body.p);
  if (!path || isUntrackedPath(path)) return noContent();

  // The platform team's own browsing isn't traffic.
  const auth = getAuthUser(req);
  if (auth?.role === "superadmin") return noContent();

  const ip = visitorIp(req);
  if (ip && overLimit(`view:${ip}`, 600, 60_000)) return noContent();

  const visitor = visitorId(req);
  const cookieKey = readCookie(req, VISIT_COOKIE);
  const continuing = UUID.test(cookieKey);
  const sessionKey = continuing ? cookieKey : crypto.randomUUID();
  const now = new Date();

  try {
    await connectDB();

    if (body.t === "leave") {
      // Only extends a visit that exists; never starts one.
      if (!continuing || visitor.isNew) return noContent();
      await SiteVisit.updateOne({ sessionKey, visitorId: visitor.id }, { $max: { lastSeenAt: now } });
      return withCookies(noContent(), req, visitor, sessionKey);
    }

    // New visits are what grow the collection: cap them per IP too.
    if (!continuing && ip && overLimit(`visit:${ip}`, 600, 60 * 60_000)) return noContent();

    const user =
      auth && SCHOOL_ROLES.has(auth.role) && mongoose.isValidObjectId(auth.id) && mongoose.isValidObjectId(auth.schoolId)
        ? { id: new mongoose.Types.ObjectId(auth.id), role: auth.role, schoolId: new mongoose.Types.ObjectId(auth.schoolId) }
        : null;

    const utm = {
      source: clip(body.u?.source, 100),
      medium: clip(body.u?.medium, 100),
      campaign: clip(body.u?.campaign, 100),
      term: clip(body.u?.term, 100),
      content: clip(body.u?.content, 100),
    };
    const ref = /^[A-Za-z\d][A-Za-z\d_-]{2,31}$/.test(body.ref ?? "") ? body.ref! : "";
    // Only a brand-new visit needs the lookup; a continuing one already has its flag.
    const returning = continuing ? !visitor.isNew : !visitor.isNew && !!(await SiteVisit.exists({ visitorId: visitor.id }));

    const filter = { sessionKey, visitorId: visitor.id };
    const pageView = {
      $max: { lastSeenAt: now },
      $set: { exitPath: path, ...(user ? { user } : {}) },
      $inc: { pageCount: 1 },
      $push: { pages: { $each: [{ path, at: now }], $slice: MAX_PAGES_PER_VISIT } },
      $addToSet: { areas: areaOf(path) },
    };
    // Applied only when this view starts the visit (also covers a visit
    // cookie whose record is gone, so no record ever lacks startedAt).
    const firstView = {
      startedAt: now,
      entryPath: path,
      ...classifySource({ referrer: clip(body.r, 2048), utm, ref, ua, req }),
      utm,
      ip,
      ...geoFrom(req),
      ...parseDevice(ua, body.mt),
      userAgent: ua.slice(0, 400),
      screen: /^\d{2,5}x\d{2,5}$/.test(body.sc ?? "") ? body.sc : "",
      language: clip(body.l, 35),
      timezone: clip(body.tz, 64),
      pwa: body.pwa === true,
      returning,
    };

    try {
      await SiteVisit.updateOne(filter, { ...pageView, $setOnInsert: firstView }, { upsert: true });
    } catch (err) {
      // Two tabs racing to start the same visit: the loser just updates it.
      if ((err as { code?: number }).code !== 11000) throw err;
      await SiteVisit.updateOne(filter, pageView);
    }
  } catch (err) {
    console.error("[track]", err instanceof Error ? err.message : err);
    return noContent();
  }

  return withCookies(noContent(), req, visitor, sessionKey);
}

function withCookies(res: NextResponse, req: Request, visitor: { id: string; isNew: boolean }, sessionKey: string) {
  if (visitor.isNew) setVisitorCookie(res, req, visitor.id);
  const secure = (req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "")) === "https";
  res.cookies.set(VISIT_COOKIE, sessionKey, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: VISIT_IDLE_MINUTES * 60 });
  return res;
}
