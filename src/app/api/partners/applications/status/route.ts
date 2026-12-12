import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { applicationByToken, replyToInfoRequest } from "@/lib/partners/applications";
import { fail, handleError, ok } from "@/lib/partners/http";
import { infoReplySchema } from "@/lib/partners/validation";

// The applicant's own status page, reached from the link in their email.
// GET  ?token=  -> status + any questions from the team
// POST { token, reply } -> answer the latest question
export async function GET(req: Request) {
  try {
    const token = new URL(req.url).searchParams.get("token") || "";
    const app = await applicationByToken(token);
    if (!app) return fail("We couldn't find that application. Check the link in your email.", 404);
    return ok({
      data: {
        applicationNo: app.applicationNo,
        name: app.fullName,
        status: app.status,
        submittedAt: app.createdAt,
        updatedAt: app.updatedAt,
        rejectionReason: app.status === "rejected" ? app.rejectionReason : "",
        questions: app.infoRequests.map((q) => ({ message: q.message, requestedAt: q.requestedAt, reply: q.reply, repliedAt: q.repliedAt })),
      },
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    if (ip) {
      const limited = await checkRateLimit({ key: `partner-reply:${ip}`, windowMs: 60 * 60 * 1000, max: 10, message: "Too many attempts. Please try again later." });
      if (limited) return limited;
    }
    const { token, reply } = infoReplySchema.parse(await req.json().catch(() => null));
    await replyToInfoRequest(token, reply);
    return ok({ message: "Reply sent. Our team will continue the review." });
  } catch (err) {
    return handleError(err, "Couldn't send your reply.");
  }
}
