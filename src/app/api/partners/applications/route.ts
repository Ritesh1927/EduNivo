import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { submitApplication } from "@/lib/partners/applications";
import { fail, handleError, ok, siteOrigin } from "@/lib/partners/http";
import { getPartnerSettings } from "@/lib/partners/settings";
import { applicationSchema } from "@/lib/partners/validation";

// Public "Become a Partner" applications (no auth).
// GET  -> { open } whether applications are being accepted
// POST -> submit; spam protection: per-IP rate limit + hidden "nickname" honeypot.
export async function GET() {
  try {
    const { applicationsOpen } = await getPartnerSettings();
    return ok({ data: { open: applicationsOpen } });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const raw = await req.json().catch(() => null);
    if (raw && typeof raw === "object" && "nickname" in raw && raw.nickname) return ok({ data: { applicationNo: "" } });

    const { applicationsOpen } = await getPartnerSettings();
    if (!applicationsOpen) return fail("Partner applications are closed right now. Please check back soon.", 403);

    const ip = getClientIp(req);
    if (ip) {
      const limited = await checkRateLimit({ key: `partner-apply:${ip}`, windowMs: 60 * 60 * 1000, max: 5, message: "Too many applications from your network. Please try again later." });
      if (limited) return limited;
    }
    const input = applicationSchema.parse(raw);
    const result = await submitApplication(input, { ip, userAgent: req.headers.get("user-agent") || "", origin: siteOrigin(req) });
    return ok({ message: "Application submitted.", data: { applicationNo: result.applicationNo, statusToken: result.token } }, 201);
  } catch (err) {
    return handleError(err, "Couldn't submit your application. Please try again.");
  }
}
