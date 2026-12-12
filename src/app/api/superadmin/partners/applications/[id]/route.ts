import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requirePartnerAdmin } from "@/lib/partners/adminAuth";
import { approveApplication, rejectApplication, requestMoreInfo } from "@/lib/partners/applications";
import { fail, handleError, isObjectId, ok, siteOrigin } from "@/lib/partners/http";
import { approvalSchema } from "@/lib/partners/validation";
import { PartnerApplication } from "@/models/partners/PartnerApplication";

type Ctx = { params: Promise<{ id: string }> };

// GET  /api/superadmin/partners/applications/:id -- full application
// POST /api/superadmin/partners/applications/:id -- { action: "approve" | "reject" | "request_info", ... }
export async function GET(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Application not found.", 404);
    await connectDB();
    const app = await PartnerApplication.findById(id).lean();
    if (!app) return fail("Application not found.", 404);
    return ok({ data: app });
  } catch (err) {
    return handleError(err, "Failed to load the application.");
  }
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), approval: approvalSchema }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().max(1000).optional().default("") }),
  z.object({ action: z.literal("request_info"), message: z.string().trim().min(5, "Write the question for the applicant.").max(2000) }),
]);

export async function POST(req: Request, { params }: Ctx) {
  const gate = await requirePartnerAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const { id } = await params;
    if (!isObjectId(id)) return fail("Application not found.", 404);
    const body = actionSchema.parse(await req.json().catch(() => null));
    const origin = siteOrigin(req);
    if (body.action === "approve") {
      const result = await approveApplication(id, body.approval, gate.admin, origin);
      return ok({ message: "Partner approved. Login details were emailed.", data: result });
    }
    if (body.action === "reject") {
      await rejectApplication(id, body.reason, gate.admin);
      return ok({ message: "Application rejected." });
    }
    await requestMoreInfo(id, body.message, gate.admin, origin);
    return ok({ message: "Question sent to the applicant." });
  } catch (err) {
    return handleError(err, "Failed to update the application.");
  }
}
