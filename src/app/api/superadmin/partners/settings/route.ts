import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { handleError, ok } from "@/lib/partners/http";
import { getPartnerSettings, updatePartnerSettings } from "@/lib/partners/settings";
import { settingsSchema } from "@/lib/partners/validation";

// GET /api/superadmin/partners/settings  |  PUT (full settings object)
export async function GET(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    return ok({ data: await getPartnerSettings() });
  } catch (err) {
    return handleError(err, "Failed to load settings.");
  }
}

export async function PUT(req: Request) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const input = settingsSchema.parse(await req.json().catch(() => null));
    return ok({ message: "Partner settings saved.", data: await updatePartnerSettings(input) });
  } catch (err) {
    return handleError(err, "Failed to save settings.");
  }
}
