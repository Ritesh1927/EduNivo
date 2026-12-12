import { z } from "zod";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { fail, handleError, isObjectId, ok } from "@/lib/partners/http";
import { deletePromoCode, duplicatePromoCode, editPromoCode, setPromoCodeState } from "@/lib/partners/promoCodes";
import { CODE_PATTERN } from "@/lib/partners/codes";
import { promoCodeEditSchema } from "@/lib/partners/validation";

type Ctx = { params: Promise<{ id: string }> };

// PATCH  /api/superadmin/partners/promo-codes/:id
//   { action: "edit", data } | { action: "disable" | "enable" | "expire" }
//   { action: "renew", expiresAt: string | null } | { action: "duplicate", code?: string }
// DELETE /api/superadmin/partners/promo-codes/:id  (only codes that never brought in a school)
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit"), data: promoCodeEditSchema }),
  z.object({ action: z.enum(["disable", "enable", "expire"]) }),
  z.object({ action: z.literal("renew"), expiresAt: z.coerce.date().nullable().optional().default(null) }),
  z.object({
    action: z.literal("duplicate"),
    code: z.string().trim().toUpperCase().refine((v) => !v || CODE_PATTERN.test(v), "Codes are 3–24 letters, numbers, - or _.").optional().default(""),
  }),
]);

export async function PATCH(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Promo code not found.", 404);
    const body = actionSchema.parse(await req.json().catch(() => null));
    if (body.action === "edit") {
      const code = await editPromoCode(id, body.data);
      return ok({ message: `${code.code} updated.` });
    }
    if (body.action === "duplicate") {
      const copy = await duplicatePromoCode(id, body.code, gate.admin);
      return ok({ message: `Duplicated as ${copy.code}.`, data: { code: copy.code } }, 201);
    }
    const code = await setPromoCodeState(id, body.action, body.action === "renew" ? body.expiresAt : undefined);
    const verb = { disable: "disabled", enable: "enabled", expire: "expired", renew: "renewed" }[body.action];
    return ok({ message: `${code.code} ${verb}.` });
  } catch (err) {
    return handleError(err, "Failed to update the promo code.");
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Promo code not found.", 404);
    await deletePromoCode(id);
    return ok({ message: "Promo code deleted." });
  } catch (err) {
    return handleError(err, "Failed to delete the promo code.");
  }
}
