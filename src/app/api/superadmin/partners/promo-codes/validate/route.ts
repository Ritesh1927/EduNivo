import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { describeAmount, normalizeCode } from "@/lib/partners/codes";
import { handleError, ok } from "@/lib/partners/http";
import { findUsableCode } from "@/lib/partners/tracking";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";

// GET /api/superadmin/partners/promo-codes/validate?code=X
// Used by the Register School dialog to check a partner code before saving.
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const code = normalizeCode(new URL(req.url).searchParams.get("code"));
    if (!code) return ok({ data: { valid: false, message: "Enter a code." } });
    const doc = await findUsableCode(code);
    if (!doc) return ok({ data: { valid: false, message: `${code} isn't an active partner code.` } });
    const owner = doc.influencerId ? await PartnerInfluencer.findById(doc.influencerId).select("name").lean() : null;
    return ok({
      data: {
        valid: true,
        code: doc.code,
        partnerName: owner?.name ?? null,
        discountType: doc.discountType,
        discountValue: doc.discountValue,
        discountLabel: describeAmount(doc.discountType, doc.discountValue),
      },
    });
  } catch (err) {
    return handleError(err, "Failed to check the code.");
  }
}
