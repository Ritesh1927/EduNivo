import { requirePartner } from "@/lib/partners/auth";
import { clearPartnerCache } from "@/lib/partners/cache";
import { handleError, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { withdrawSchema } from "@/lib/partners/validation";
import { requestWithdrawal } from "@/lib/partners/wallet";
import { PartnerWithdrawRequest } from "@/models/partners/PartnerWithdrawRequest";

// GET  /api/partners/me/withdrawals?page= -- own withdrawal history
// POST /api/partners/me/withdrawals { amount, method, note } -- request a payout
export async function GET(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const { page, limit, skip } = pageParams(new URL(req.url).searchParams, 10);
    const filter = { influencerId: gate.influencer._id };
    const [rows, total] = await Promise.all([
      PartnerWithdrawRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select("requestNo amount method status adminNote transactionRef history createdAt paidAt").lean(),
      PartnerWithdrawRequest.countDocuments(filter),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load withdrawals.");
  }
}

export async function POST(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const input = withdrawSchema.parse(await req.json().catch(() => null));
    const request = await requestWithdrawal(gate.influencer, input);
    clearPartnerCache();
    return ok({ message: `Withdrawal ${request.requestNo} requested.`, data: { requestNo: request.requestNo } }, 201);
  } catch (err) {
    return handleError(err, "Couldn't request the withdrawal.");
  }
}
