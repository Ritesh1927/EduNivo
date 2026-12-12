import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { describeAmount } from "@/lib/partners/codes";
import { clearRefCookie, readCookie, REF_COOKIE, setRefCookie, setVisitorCookie, visitorId } from "@/lib/partners/cookies";
import { handleError } from "@/lib/partners/http";
import { findUsableCode, recordClick } from "@/lib/partners/tracking";

// Referral link tracking for /register?ref=CODE (no auth).
// POST { ref } -> records the click, remembers the code in a cookie.
// GET          -> the referral this browser is carrying, if still valid.

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as { ref?: unknown } | null;
    const visitor = visitorId(req);
    const ip = getClientIp(req);
    // Bounded per IP so nobody can inflate a partner's click count.
    const limited = ip ? await checkRateLimit({ key: `partner-click:${ip}`, windowMs: 60 * 60 * 1000, max: 60, message: "Too many requests." }) : null;
    const result = limited ? null : await recordClick(body?.ref, visitor.id);

    const res = NextResponse.json({
      success: true,
      data: result ? { code: result.code, discountLabel: describeAmount(result.discountType, result.discountValue), discountValue: result.discountValue, rememberUntil: result.rememberUntil } : null,
    });
    if (visitor.isNew) setVisitorCookie(res, req, visitor.id);
    if (result) setRefCookie(res, req, result.code, result.rememberUntil);
    return res;
  } catch (err) {
    return handleError(err);
  }
}

export async function GET(req: Request) {
  try {
    const stored = readCookie(req, REF_COOKIE);
    if (!stored) return NextResponse.json({ success: true, data: null });
    const code = await findUsableCode(stored);
    const res = NextResponse.json({ success: true, data: code ? { code: code.code, discountLabel: describeAmount(code.discountType, code.discountValue), discountValue: code.discountValue } : null });
    if (!code) clearRefCookie(res); // expired, disabled or used up since the click
    return res;
  } catch (err) {
    return handleError(err);
  }
}
