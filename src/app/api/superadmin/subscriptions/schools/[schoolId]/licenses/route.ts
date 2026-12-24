import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { fail, handleError, isObjectId, ok } from "@/lib/subscriptions/http";
import { grantLicenseSchema } from "@/lib/subscriptions/validation";
import { grantLicense, resolveSchoolId } from "@/lib/subscriptions/schools";

// POST -- grant a feature to a school by hand (complimentary / custom deal).
export async function POST(req: Request, { params }: { params: Promise<{ schoolId: string }> }) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const schoolId = await resolveSchoolId((await params).schoolId);
    if (!isObjectId(schoolId)) return fail("School not found.", 404);
    const input = grantLicenseSchema.parse(await req.json());
    const lic = await grantLicense(schoolId, input, gate.actor);
    return ok({ data: lic, message: `${lic.featureName} granted.` }, 201);
  } catch (err) {
    return handleError(err, "Failed to grant the license.");
  }
}
