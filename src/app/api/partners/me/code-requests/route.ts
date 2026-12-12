import { requirePartner } from "@/lib/partners/auth";
import { createCodeRequest, MAX_PENDING_CODE_REQUESTS } from "@/lib/partners/codeRequests";
import { handleError, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { codeRequestSchema } from "@/lib/partners/validation";
import { PartnerCodeRequest } from "@/models/partners/PartnerCodeRequest";

// GET  /api/partners/me/code-requests?page= -- own promo code requests, newest first
// POST /api/partners/me/code-requests { type, preferredCode?, ..., message } -- ask for a new code
export async function GET(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const { page, limit, skip } = pageParams(new URL(req.url).searchParams, 10);
    const filter = { influencerId: gate.influencer._id };
    const [rows, total, pending] = await Promise.all([
      PartnerCodeRequest.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select("requestNo type preferredCode platform eventName eventDate discountPercent validUntil expectedSchools message status adminNote code reviewedAt createdAt")
        .lean(),
      PartnerCodeRequest.countDocuments(filter),
      PartnerCodeRequest.countDocuments({ ...filter, status: "pending" }),
    ]);
    return ok({ data: rows, pendingCount: pending, maxPending: MAX_PENDING_CODE_REQUESTS, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load your requests.");
  }
}

export async function POST(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const input = codeRequestSchema.parse(await req.json().catch(() => null));
    const request = await createCodeRequest(gate.influencer, input);
    return ok({ message: `Request ${request.requestNo} sent to EduNivo for review.`, data: { requestNo: request.requestNo } }, 201);
  } catch (err) {
    return handleError(err, "Couldn't send your request.");
  }
}
