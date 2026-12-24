import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit, clearSettingsCache, getSubSettings } from "@/lib/subscriptions/core";
import { handleError, ok } from "@/lib/subscriptions/http";
import { clearAccessCache } from "@/lib/subscriptions/access";
import { razorpayEnabled } from "@/lib/subscriptions/orders";
import { settingsSchema } from "@/lib/subscriptions/validation";
import { SubSettings } from "@/models/subscriptions/SubSettings";

export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const settings = await getSubSettings(true);
    return ok({ data: { ...settings, razorpayEnabled: razorpayEnabled(), webhookConfigured: !!process.env.RAZORPAY_WEBHOOK_SECRET } });
  } catch (err) {
    return handleError(err, "Failed to load settings.");
  }
}

export async function PATCH(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const input = settingsSchema.parse(await req.json());
    await connectDB();
    const before = await getSubSettings(true);
    await SubSettings.updateOne({ _id: "global" }, { $set: { ...input, updatedByName: gate.actor.name } }, { upsert: true });
    clearSettingsCache();
    clearAccessCache();
    const changed = (Object.keys(input) as (keyof typeof input)[]).filter((k) => JSON.stringify(input[k]) !== JSON.stringify(before[k]));
    if (changed.length) {
      await audit(gate.actor, "settings.updated", "settings", "global", `Settings changed: ${changed.join(", ")}`, {
        enforceFeatureAccess: input.enforceFeatureAccess !== before.enforceFeatureAccess ? input.enforceFeatureAccess : undefined,
      });
    }
    return ok({ data: await getSubSettings(true), message: "Settings saved." });
  } catch (err) {
    return handleError(err, "Failed to save settings.");
  }
}
