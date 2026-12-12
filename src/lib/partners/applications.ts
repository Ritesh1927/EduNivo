import crypto from "crypto";
import type { z } from "zod";
import { connectDB } from "@/lib/db";
import { generatePassword } from "@/lib/helpers";
import { PartnerApplication } from "@/models/partners/PartnerApplication";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { PartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import { PartnerCampaign } from "@/models/partners/PartnerCampaign";
import { PartnerWallet } from "@/models/partners/PartnerWallet";
import type { applicationSchema, approvalSchema } from "./validation";
import { PartnerError } from "./http";
import { nextNumber } from "./settings";
import { referralLink } from "./codes";
import { ensureWallet } from "./wallet";
import { notifyAdmins, notifyInfluencer } from "./notify";
import { clearPartnerCache } from "./cache";
import type { PartnerAdmin } from "./adminAuth";
import {
  sendApplicationReceivedEmail, sendApprovedEmail, sendInfoRequestEmail, sendNewApplicationAdminEmail, sendRejectedEmail,
} from "./emails";

// Partner application lifecycle: submit -> (request info <-> reply) ->
// approve (creates the partner account, wallet and promo code) or reject.

export const statusUrl = (origin: string, token: string) => `${origin}/become-a-partner/status?token=${token}`;

export async function submitApplication(input: z.infer<typeof applicationSchema>, meta: { ip: string; userAgent: string; origin: string }) {
  await connectDB();
  const email = input.email.toLowerCase();
  if (await PartnerInfluencer.exists({ email })) throw new PartnerError("This email already has a partner account. Sign in to the Partner Portal instead.", 409);
  if (await PartnerApplication.exists({ email, status: { $in: ["pending", "info_requested"] } })) {
    throw new PartnerError("You already have an application under review. Check your email for its status link.", 409);
  }
  const token = crypto.randomBytes(24).toString("hex");
  // The one profile link is stored under its platform (website / other -> website).
  const socialKey = ["instagram", "youtube", "facebook", "linkedin"].includes(input.primaryPlatform) ? input.primaryPlatform : "website";
  const socials: Record<string, string> = { [socialKey]: input.profileLink };
  // The optional second link goes under the platform its URL names (else "website").
  if (input.otherLink) {
    const guess = ["instagram", "youtube", "facebook", "linkedin"].find((k) => input.otherLink.toLowerCase().includes(k)) ?? "website";
    socials[guess in socials ? "website" : guess] ??= input.otherLink;
  }
  const app = await PartnerApplication.create({
    fullName: input.fullName,
    email,
    phone: input.phone,
    country: input.country,
    state: input.state,
    city: input.city,
    primaryPlatform: input.primaryPlatform,
    socials,
    followers: input.followers,
    averageViews: input.averageViews,
    audienceType: input.audienceType,
    promotionMethod: input.promotionMethod,
    experience: input.experience,
    about: input.about,
    applicationNo: await nextNumber("APP"),
    agreedAt: new Date(),
    accessToken: token,
    ipAddress: meta.ip,
    userAgent: meta.userAgent.slice(0, 300),
  });
  await notifyAdmins({ type: "new_application", title: `New partner application: ${app.fullName}`, body: `${app.applicationNo} · ${app.followers.toLocaleString("en-IN")} followers`, link: `/super-admin/partners/applications?open=${app._id}` });
  await Promise.all([
    sendApplicationReceivedEmail(email, { name: app.fullName, applicationNo: app.applicationNo, statusUrl: statusUrl(meta.origin, token) }),
    sendNewApplicationAdminEmail({ name: app.fullName, email, applicationNo: app.applicationNo, platform: app.primaryPlatform, followers: app.followers, adminUrl: `${meta.origin}/super-admin/partners/applications?open=${app._id}` }),
  ]);
  clearPartnerCache();
  return { applicationNo: app.applicationNo, token };
}

/** Atomically moves an application out of review, so two admins can't act on it twice. */
async function claim(id: string, set: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const app = await PartnerApplication.findOneAndUpdate({ _id: id, status: { $in: ["pending", "info_requested"] } }, { $set: set, ...extra }, { returnDocument: "after" });
  if (!app) throw new PartnerError("This application has already been decided.", 409);
  return app;
}

export async function approveApplication(id: string, input: z.infer<typeof approvalSchema>, admin: PartnerAdmin, origin: string) {
  await connectDB();
  const existing = await PartnerApplication.findById(id).lean();
  if (!existing) throw new PartnerError("Application not found.", 404);
  if (await PartnerInfluencer.exists({ email: existing.email })) throw new PartnerError("A partner account already uses this email.", 409);
  if (await PartnerPromoCode.exists({ code: input.code })) throw new PartnerError(`The code ${input.code} is already taken. Choose another.`, 409);
  if (input.campaignId && !(await PartnerCampaign.exists({ _id: input.campaignId }))) throw new PartnerError("That campaign no longer exists.");

  const app = await claim(id, { status: "approved", reviewedBy: admin.id, reviewedByName: admin.name, reviewedAt: new Date(), internalNotes: input.internalNotes });

  const password = generatePassword(10);
  let influencerId: unknown = null;
  try {
    const influencer = await PartnerInfluencer.create({
      name: app.fullName,
      email: app.email,
      phone: app.phone,
      password,
      country: app.country,
      state: app.state,
      city: app.city,
      primaryPlatform: app.primaryPlatform,
      socials: app.socials,
      followers: app.followers,
      payout: app.payout,
      applicationId: app._id,
    });
    influencerId = influencer._id;
    await ensureWallet(influencer._id);
    const promo = await PartnerPromoCode.create({
      code: input.code,
      influencerId: influencer._id,
      campaignId: input.campaignId,
      discountType: input.discountType,
      discountValue: input.discountValue,
      commissionType: input.commissionType,
      commissionValue: input.commissionValue,
      commissionPlan: input.commissionPlan,
      renewalCommissionValue: input.commissionPlan === "lifetime" ? input.renewalCommissionValue : null,
      usageLimit: input.usageLimit,
      expiresAt: input.expiresAt,
      notes: input.internalNotes,
      createdBy: admin.id,
      createdByName: admin.name,
    });
    if (input.campaignId) await PartnerCampaign.updateOne({ _id: input.campaignId }, { $addToSet: { influencerIds: influencer._id } });
    await PartnerApplication.updateOne({ _id: app._id }, { $set: { influencerId: influencer._id } });

    const link = referralLink(origin, promo.code);
    await notifyInfluencer(influencer._id, { type: "approved", title: "Welcome to the EduNivo Partner Program!", body: "Your application was approved and your dashboard is ready.", link: "/partner" });
    await notifyInfluencer(influencer._id, { type: "promo_assigned", title: `Promo code ${promo.code} assigned`, body: "Share your referral link to start earning.", link: "/partner" });
    await sendApprovedEmail(app.email, { name: app.fullName, email: app.email, password, code: promo.code, referralUrl: link, loginUrl: `${origin}/partner/login` });
    clearPartnerCache();
    // Returned once so the Super Admin can share it if the welcome email doesn't arrive.
    return { influencerId: String(influencer._id), email: app.email, code: promo.code, referralLink: link, temporaryPassword: password };
  } catch (err) {
    // Undo everything so the application can be approved again cleanly.
    if (influencerId) {
      await Promise.all([PartnerInfluencer.deleteOne({ _id: influencerId }), PartnerWallet.deleteOne({ influencerId }), PartnerPromoCode.deleteOne({ influencerId, usedCount: 0 })]);
    }
    await PartnerApplication.updateOne({ _id: app._id }, { $set: { status: existing.status, reviewedBy: null, reviewedByName: "", reviewedAt: null, influencerId: null } });
    throw err;
  }
}

export async function rejectApplication(id: string, reason: string, admin: PartnerAdmin) {
  await connectDB();
  const app = await claim(id, { status: "rejected", rejectionReason: reason, reviewedBy: admin.id, reviewedByName: admin.name, reviewedAt: new Date() });
  await sendRejectedEmail(app.email, { name: app.fullName, reason });
  clearPartnerCache();
  return app;
}

export async function requestMoreInfo(id: string, message: string, admin: PartnerAdmin, origin: string) {
  await connectDB();
  const app = await PartnerApplication.findOneAndUpdate(
    { _id: id, status: { $in: ["pending", "info_requested"] } },
    { $set: { status: "info_requested" }, $push: { infoRequests: { message, requestedAt: new Date(), requestedByName: admin.name, reply: "", repliedAt: null } } },
    { returnDocument: "after" },
  ).select("+accessToken");
  if (!app) throw new PartnerError("This application has already been decided.", 409);
  await sendInfoRequestEmail(app.email, { name: app.fullName, message, statusUrl: statusUrl(origin, app.accessToken) });
  clearPartnerCache();
  return app;
}

/** Public: the applicant's own view, found by the secret token in their email link. */
export async function applicationByToken(token: string) {
  await connectDB();
  if (!/^[a-f\d]{48}$/i.test(token)) return null;
  return PartnerApplication.findOne({ accessToken: token }).select("applicationNo fullName status infoRequests rejectionReason createdAt updatedAt").lean();
}

export async function replyToInfoRequest(token: string, reply: string) {
  await connectDB();
  const app = await PartnerApplication.findOne({ accessToken: token, status: "info_requested" });
  if (!app) throw new PartnerError("There's no open question on this application.", 409);
  const last = app.infoRequests[app.infoRequests.length - 1];
  if (last) {
    last.reply = reply;
    last.repliedAt = new Date();
  }
  app.status = "pending";
  await app.save();
  await notifyAdmins({ type: "application_reply", title: `${app.fullName} replied to your question`, body: app.applicationNo, link: `/super-admin/partners/applications?open=${app._id}` });
  clearPartnerCache();
}
