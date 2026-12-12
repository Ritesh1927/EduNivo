import type { z } from "zod";
import { connectDB } from "@/lib/db";
import { PartnerCodeRequest } from "@/models/partners/PartnerCodeRequest";
import { PartnerInfluencer, type IPartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import type { codeRequestDecisionSchema, codeRequestSchema } from "./validation";
import type { PartnerAdmin } from "./adminAuth";
import { PartnerError } from "./http";
import { nextNumber } from "./settings";
import { notifyAdmins, notifyInfluencer } from "./notify";
import { createPromoCode } from "./promoCodes";
import { referralLink } from "./codes";
import { sendCodeRequestDecisionEmail } from "./emails";
import { clearPartnerCache } from "./cache";
import { CODE_REQUEST_LABELS } from "./options";

// Extra promo codes requested from the Partner Portal. The partner only
// proposes; a Super Admin approves (creating a normal promo code with the
// terms they choose) or rejects with a reason.

/** Open requests a partner may have waiting at once. */
export const MAX_PENDING_CODE_REQUESTS = 3;
const MAX_REQUESTS_PER_DAY = 10;

type Approval = Extract<z.infer<typeof codeRequestDecisionSchema>, { action: "approve" }>["approval"];

const amount = (type: string, value: number) => (type === "percentage" ? `${value}%` : `₹${value.toLocaleString("en-IN")}`);
const longDate = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export async function createCodeRequest(partner: IPartnerInfluencer, input: z.infer<typeof codeRequestSchema>) {
  await connectDB();
  const [pending, today] = await Promise.all([
    PartnerCodeRequest.countDocuments({ influencerId: partner._id, status: "pending" }),
    PartnerCodeRequest.countDocuments({ influencerId: partner._id, createdAt: { $gte: new Date(Date.now() - 86_400_000) } }),
  ]);
  if (pending >= MAX_PENDING_CODE_REQUESTS) throw new PartnerError(`You already have ${MAX_PENDING_CODE_REQUESTS} requests waiting for review. Please wait for a decision, or cancel one.`, 409);
  if (today >= MAX_REQUESTS_PER_DAY) throw new PartnerError("You've sent a lot of requests today. Please try again tomorrow.", 429);
  if (input.preferredCode && (await PartnerPromoCode.exists({ code: input.preferredCode }))) {
    throw new PartnerError(`${input.preferredCode} is already taken. Try a different code.`, 409);
  }

  const request = await PartnerCodeRequest.create({
    requestNo: await nextNumber("CR"),
    influencerId: partner._id,
    type: input.type,
    preferredCode: input.preferredCode,
    platform: input.type === "channel" ? input.platform : "",
    eventName: input.type === "event" ? input.eventName : "",
    eventDate: input.type === "event" ? input.eventDate : null,
    discountPercent: input.discountPercent,
    validUntil: input.validUntil,
    expectedSchools: input.expectedSchools,
    message: input.message,
  });
  await notifyAdmins({
    type: "code_request",
    title: `Promo code request: ${CODE_REQUEST_LABELS[input.type].label}`,
    body: `${partner.name} · ${request.requestNo}`,
    link: "/super-admin/partners/code-requests",
  });
  return request;
}

export async function cancelCodeRequest(influencerId: IPartnerInfluencer["_id"], id: string) {
  await connectDB();
  const done = await PartnerCodeRequest.findOneAndUpdate({ _id: id, influencerId, status: "pending" }, { status: "cancelled", reviewedAt: new Date() }, { returnDocument: "after" });
  if (!done) throw new PartnerError("Only requests that are still waiting for review can be cancelled.", 409);
  return done;
}

async function loadPending(id: string) {
  await connectDB();
  const request = await PartnerCodeRequest.findById(id);
  if (!request) throw new PartnerError("Request not found.", 404);
  if (request.status !== "pending") throw new PartnerError(`This request was already ${request.status}.`, 409);
  const partner = await PartnerInfluencer.findById(request.influencerId).select("name email status");
  if (!partner) throw new PartnerError("That partner no longer exists.", 409);
  return { request, partner };
}

export async function approveCodeRequest(id: string, approval: Approval, admin: PartnerAdmin, origin: string) {
  const { request, partner } = await loadPending(id);
  if (partner.status !== "active") throw new PartnerError("This partner is inactive. Reactivate them before approving a new code.", 409);

  // Claim the request first so two admins can't approve it twice.
  const claimed = await PartnerCodeRequest.findOneAndUpdate(
    { _id: id, status: "pending" },
    { status: "approved", reviewedByName: admin.name, reviewedAt: new Date(), adminNote: approval.notes },
    { returnDocument: "after" },
  );
  if (!claimed) throw new PartnerError("Someone else just reviewed this request.", 409);

  let created;
  try {
    created = await createPromoCode({ ...approval, influencerId: String(partner._id) }, admin, { announce: false });
  } catch (err) {
    await PartnerCodeRequest.updateOne({ _id: id }, { status: "pending", reviewedByName: "", reviewedAt: null, adminNote: "" });
    throw err;
  }
  claimed.promoCodeId = created._id;
  claimed.code = created.code;
  await claimed.save();

  const typeLabel = CODE_REQUEST_LABELS[request.type].label;
  const link = referralLink(origin, created.code);
  await notifyInfluencer(partner._id, {
    type: "code_request_approved",
    title: `Your new code ${created.code} is ready`,
    body: `${typeLabel} · request ${request.requestNo} approved`,
    link: "/partner/codes",
  });
  await sendCodeRequestDecisionEmail(partner.email, {
    name: partner.name,
    requestNo: request.requestNo,
    typeLabel,
    approved: true,
    code: created.code,
    discount: amount(created.discountType, created.discountValue),
    commission: `${amount(created.commissionType, created.commissionValue)} ${created.commissionPlan === "lifetime" ? "on every payment" : "on the first payment"}`,
    validUntil: created.expiresAt ? longDate(created.expiresAt) : "No expiry",
    referralUrl: link,
    note: "",
    portalUrl: `${origin}/partner/codes`,
  });
  clearPartnerCache();
  return { code: created.code, referralLink: link };
}

export async function rejectCodeRequest(id: string, note: string, admin: PartnerAdmin, origin: string) {
  const { request, partner } = await loadPending(id);
  const done = await PartnerCodeRequest.findOneAndUpdate(
    { _id: id, status: "pending" },
    { status: "rejected", adminNote: note, reviewedByName: admin.name, reviewedAt: new Date() },
    { returnDocument: "after" },
  );
  if (!done) throw new PartnerError("Someone else just reviewed this request.", 409);
  const typeLabel = CODE_REQUEST_LABELS[request.type].label;
  await notifyInfluencer(partner._id, { type: "code_request_rejected", title: `Code request ${request.requestNo} wasn't approved`, body: note, link: "/partner/codes" });
  await sendCodeRequestDecisionEmail(partner.email, { name: partner.name, requestNo: request.requestNo, typeLabel, approved: false, note, portalUrl: `${origin}/partner/codes` });
  return done;
}
