import type { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { PartnerPromoCode, type IPartnerPromoCode } from "@/models/partners/PartnerPromoCode";
import { PartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { PartnerEvent, type AttributionSource } from "@/models/partners/PartnerEvent";
import { PartnerAttribution } from "@/models/partners/PartnerAttribution";
import { PartnerRegistration } from "@/models/partners/PartnerRegistration";
import { PartnerCommission } from "@/models/partners/PartnerCommission";
import { commissionFor, effectiveCodeStatus, normalizeCode, renewalTerms, roundMoney } from "./codes";
import { getPartnerSettings } from "./settings";
import { addPendingCommission, approveCommission } from "./wallet";
import { notifyInfluencer } from "./notify";
import { clearPartnerCache } from "./cache";

// Referral tracking and school attribution. The two "hook" functions at
// the bottom are the ONLY places the Partner module is called from
// existing ERP code (the Super Admin school create / update routes), and
// both are written to never throw: the ERP flow they sit in must behave
// exactly as before whatever happens here.

type Id = Types.ObjectId | string;

const inr = (n: number) => `₹${roundMoney(n).toLocaleString("en-IN")}`;

/**
 * A code that can be used for a NEW referral right now: exists, active,
 * not expired, uses left, and its partner (if any) is active.
 */
export async function findUsableCode(raw: unknown): Promise<IPartnerPromoCode | null> {
  const code = normalizeCode(raw);
  if (!code) return null;
  await connectDB();
  const doc = await PartnerPromoCode.findOne({ code });
  if (!doc || effectiveCodeStatus(doc) !== "active") return null;
  if (doc.influencerId) {
    const owner = await PartnerInfluencer.findById(doc.influencerId).select("status").lean();
    if (owner?.status !== "active") return null;
  }
  return doc;
}

/** A referral-link visit. Returns how long the browser should remember the code. */
export async function recordClick(raw: unknown, visitorId: string) {
  const code = await findUsableCode(raw);
  if (!code) return null;
  await PartnerEvent.create({ type: "click", influencerId: code.influencerId, promoCodeId: code._id, code: code.code, campaignId: code.campaignId, visitorId, source: "referral_link" });
  const settings = await getPartnerSettings();
  const windowMs = settings.referralWindowDays * 86_400_000;
  // Remember the referral for the configured window, but never past the code's own expiry.
  const rememberUntil = new Date(Math.min(Date.now() + windowMs, code.expiresAt ? new Date(code.expiresAt).getTime() : Infinity));
  return { code: code.code, discountType: code.discountType, discountValue: code.discountValue, rememberUntil };
}

export async function recordRegistration(input: { schoolName: string; contactName: string; email: string; phone: string; city: string; students: string }, rawCode: unknown, visitorId: string, ipAddress: string) {
  const code = await findUsableCode(rawCode);
  const registration = await PartnerRegistration.create({
    ...input,
    email: input.email.toLowerCase(),
    code: code?.code ?? "",
    promoCodeId: code?._id ?? null,
    influencerId: code?.influencerId ?? null,
    campaignId: code?.campaignId ?? null,
    visitorId,
    ipAddress,
  });
  if (code) {
    await PartnerEvent.create({ type: "registration", influencerId: code.influencerId, promoCodeId: code._id, code: code.code, campaignId: code.campaignId, registrationId: registration._id, visitorId, source: "referral_link" });
    if (code.influencerId) {
      await notifyInfluencer(code.influencerId, { type: "school_registered", title: "New school registration", body: `${input.schoolName} signed up through your link.`, link: "/partner" });
    }
  }
  return { registration, code };
}

// ---- Payments & commission ------------------------------------------------------

/**
 * A payment by an attributed school. The first paid license is the
 * subscription purchase; later ones are renewals (commission only on
 * lifetime plans). A zero-amount first license is still a trial.
 */
async function recordPayment(schoolId: Id, amount: number) {
  const attribution = await PartnerAttribution.findOne({ schoolId });
  if (!attribution) return;
  const isFirst = attribution.paymentsCount === 0;
  if (isFirst && amount <= 0) return; // still on a free / trial license

  const event = await PartnerEvent.create({
    type: isFirst ? "subscription_purchased" : "renewal",
    influencerId: attribution.influencerId,
    promoCodeId: attribution.promoCodeId,
    code: attribution.code,
    campaignId: attribution.campaignId,
    schoolId,
    amount: roundMoney(Math.max(0, amount)),
    source: attribution.source,
  });
  const now = new Date();
  await PartnerAttribution.updateOne(
    { _id: attribution._id },
    { $inc: { paymentsCount: 1, totalRevenue: roundMoney(Math.max(0, amount)) }, $set: { lastPaidAt: now, ...(isFirst ? { firstPaidAt: now } : {}) } },
  );

  clearPartnerCache();
  if (!attribution.influencerId || amount <= 0) return;
  const terms = isFirst ? { type: attribution.terms.commissionType, value: attribution.terms.commissionValue } : renewalTerms(attribution.terms);
  if (!terms) return;
  const commission = commissionFor(amount, terms.type, terms.value);
  if (commission <= 0) return;

  const created = await PartnerCommission.create({
    influencerId: attribution.influencerId,
    schoolId,
    schoolName: attribution.schoolName,
    promoCodeId: attribution.promoCodeId,
    code: attribution.code,
    campaignId: attribution.campaignId,
    attributionId: attribution._id,
    eventId: event._id,
    kind: isFirst ? "first_payment" : "renewal",
    baseAmount: roundMoney(amount),
    commissionType: terms.type,
    rate: terms.value,
    amount: commission,
    history: [{ status: "pending", at: now, byName: "System", note: "Calculated automatically" }],
  });
  await addPendingCommission(attribution.influencerId, commission);
  await notifyInfluencer(attribution.influencerId, {
    type: "commission_added",
    title: `${inr(commission)} commission added`,
    body: `${attribution.schoolName} · ${isFirst ? "first payment" : "renewal"} of ${inr(amount)}.`,
    link: "/partner/earnings",
  });
  const settings = await getPartnerSettings();
  if (settings.autoApproveCommissions) await approveCommission(created._id, "Auto-approved");
}

// ---- Hooks called from existing ERP routes ----------------------------------------

/**
 * Called after a Super Admin registers a school. Credits the partner whose
 * code was entered, or (if none) whose referral link the school's admin
 * email registered through.
 */
export async function attributeNewSchool(input: {
  schoolId: Id;
  schoolName: string;
  adminEmail: string;
  partnerCode?: unknown;
  totalAmount: number;
}): Promise<void> {
  try {
    await connectDB();
    const email = String(input.adminEmail || "").toLowerCase();
    let code: IPartnerPromoCode | null = null;
    let source: AttributionSource = "promo_code";
    let registrationId: Types.ObjectId | null = null;

    const typed = normalizeCode(input.partnerCode);
    if (typed) {
      code = await findUsableCode(typed);
      if (!code) return;
    }
    const registration = await PartnerRegistration.findOne({ email, status: "new", ...(code ? { promoCodeId: code._id } : { promoCodeId: { $ne: null } }) }).sort({ createdAt: -1 });
    if (registration) {
      registrationId = registration._id;
      if (!code) {
        // The referral happened while the code was valid, so honour it even if
        // it has expired since -- but not if it was disabled or is used up.
        code = await PartnerPromoCode.findById(registration.promoCodeId);
        if (!code || code.status === "disabled") return;
        source = "email_match";
      } else {
        source = "referral_link";
      }
    }
    if (!code) return;

    // Consume one use atomically (respects the usage limit under concurrency).
    const consumed = await PartnerPromoCode.findOneAndUpdate(
      { _id: code._id, status: { $ne: "disabled" }, $or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }] },
      { $inc: { usedCount: 1 } },
      { returnDocument: "after" },
    );
    if (!consumed) return;

    const attribution = await PartnerAttribution.create({
      schoolId: input.schoolId,
      schoolName: input.schoolName,
      influencerId: code.influencerId,
      promoCodeId: code._id,
      code: code.code,
      campaignId: code.campaignId,
      registrationId,
      source,
      terms: {
        commissionType: code.commissionType,
        commissionValue: code.commissionValue,
        commissionPlan: code.commissionPlan,
        renewalCommissionValue: code.renewalCommissionValue,
      },
      discountType: code.discountType,
      discountValue: code.discountValue,
    });

    await PartnerEvent.create({ type: "school_created", influencerId: code.influencerId, promoCodeId: code._id, code: code.code, campaignId: code.campaignId, schoolId: input.schoolId, registrationId, source });
    if (registration) await PartnerRegistration.updateOne({ _id: registration._id }, { $set: { status: "converted", schoolId: input.schoolId } });
    if (code.influencerId) {
      await notifyInfluencer(code.influencerId, { type: "school_created", title: "A school you referred is now on EduNivo", body: input.schoolName, link: "/partner" });
    }

    clearPartnerCache();
    if (input.totalAmount > 0) {
      await recordPayment(input.schoolId, input.totalAmount);
    } else {
      await PartnerEvent.create({ type: "trial_started", influencerId: code.influencerId, promoCodeId: code._id, code: code.code, campaignId: code.campaignId, schoolId: input.schoolId, source: attribution.source });
    }
  } catch (err) {
    console.error("[partners] attributeNewSchool failed (school registration unaffected)", err);
  }
}

/**
 * Called after a Super Admin updates a school. Only a license whose end
 * date moved later counts as a renewal / payment.
 */
export async function recordSchoolLicenseChange(input: {
  schoolId: Id;
  previousEndDate: Date | null | undefined;
  license: { endDate?: unknown; totalAmount?: unknown } | null | undefined;
}): Promise<void> {
  try {
    if (!input.license?.endDate) return;
    const newEnd = new Date(String(input.license.endDate));
    if (Number.isNaN(newEnd.getTime())) return;
    if (input.previousEndDate && newEnd.getTime() <= new Date(input.previousEndDate).getTime()) return;
    await connectDB();
    if (!(await PartnerAttribution.exists({ schoolId: input.schoolId }))) return;
    await recordPayment(input.schoolId, Number(input.license.totalAmount) || 0);
  } catch (err) {
    console.error("[partners] recordSchoolLicenseChange failed (school update unaffected)", err);
  }
}
