import { requirePartner } from "@/lib/partners/auth";
import { handleError, ok, pageMeta, pageParams } from "@/lib/partners/http";
import { PartnerWalletTransaction } from "@/models/partners/PartnerWallet";

// GET /api/partners/me/transactions?page= -- own wallet ledger
export async function GET(req: Request) {
  const gate = await requirePartner(req);
  if ("error" in gate) return gate.error;
  try {
    const { page, limit, skip } = pageParams(new URL(req.url).searchParams, 15);
    const filter = { influencerId: gate.influencer._id };
    const [rows, total] = await Promise.all([
      PartnerWalletTransaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select("kind direction amount availableAfter description createdAt").lean(),
      PartnerWalletTransaction.countDocuments(filter),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load transactions.");
  }
}
