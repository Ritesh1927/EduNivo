import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { clearRefCookie, readCookie, REF_COOKIE, setVisitorCookie, visitorId } from "@/lib/partners/cookies";
import { sendRegistrationAdminEmail } from "@/lib/partners/emails";
import { handleError, ok } from "@/lib/partners/http";
import { recordRegistration } from "@/lib/partners/tracking";
import { registrationSchema } from "@/lib/partners/validation";

// POST /api/partners/register -- public "Register your school" request.
// The partner code comes from the form (ref) or the referral cookie.
export async function POST(req: Request) {
  try {
    const raw = await req.json().catch(() => null);
    if (raw && typeof raw === "object" && "nickname" in raw && raw.nickname) return ok({});

    const ip = getClientIp(req);
    if (ip) {
      const limited = await checkRateLimit({ key: `partner-register:${ip}`, windowMs: 60 * 60 * 1000, max: 5, message: "Too many requests from your network. Please try again later." });
      if (limited) return limited;
    }
    const input = registrationSchema.parse(raw);
    const visitor = visitorId(req);
    const { ref, visitorId: _ignored, nickname: _nick, ...fields } = input;
    void _ignored;
    void _nick;
    const { code } = await recordRegistration(fields, ref || readCookie(req, REF_COOKIE), visitor.id, ip);
    await sendRegistrationAdminEmail({ ...fields, code: code?.code ?? "" });

    const res = NextResponse.json({ success: true, message: "Registration received.", data: { referred: !!code } }, { status: 201 });
    if (visitor.isNew) setVisitorCookie(res, req, visitor.id);
    clearRefCookie(res);
    return res;
  } catch (err) {
    return handleError(err, "Couldn't send your registration. Please try again.");
  }
}
