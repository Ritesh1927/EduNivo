import { connectDB } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { signPartnerToken } from "@/lib/partners/auth";
import { fail, handleError, ok } from "@/lib/partners/http";
import { loginSchema } from "@/lib/partners/validation";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";

// POST /api/partners/auth/login -- Partner Portal sign-in (separate from school / Super Admin logins).
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    if (ip) {
      const limited = await checkRateLimit({ key: `partner-login:${ip}`, windowMs: 15 * 60 * 1000, max: 10, message: "Too many attempts. Please try again in a few minutes." });
      if (limited) return limited;
    }
    const { email, password } = loginSchema.parse(await req.json().catch(() => null));
    await connectDB();
    const influencer = await PartnerInfluencer.findOne({ email: email.toLowerCase() }).select("+password");
    if (!influencer || !(await influencer.comparePassword(password))) return fail("Incorrect email or password.", 401);
    if (influencer.status !== "active") return fail("Your partner account is inactive. Contact EduNivo support.", 403);
    influencer.lastLoginAt = new Date();
    await influencer.save();
    return ok({
      data: {
        token: signPartnerToken(influencer),
        user: { id: String(influencer._id), name: influencer.name, email: influencer.email, mustChangePassword: influencer.mustChangePassword },
      },
    });
  } catch (err) {
    return handleError(err, "Couldn't sign you in.");
  }
}
