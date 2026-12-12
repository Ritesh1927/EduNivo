import { z } from "zod";
import { CODE_PATTERN } from "./codes";
import { AUDIENCE_TYPES, CODE_REQUEST_TYPES, EXPERIENCE_LEVELS, PLATFORM_OPTIONS, GST_RE, IFSC_RE, INDIAN_MOBILE_RE, PAN_RE, PHONE_RE, PROMOTION_METHODS, STUDENT_RANGES, UPI_RE } from "./options";

// Request schemas for every Partner Program route (server-side source of
// truth; the forms mirror these rules for instant feedback).

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => text(max).optional().default("");
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id.");
const nullableId = objectId.nullable().optional().default(null);
const count = (label: string) => z.coerce.number({ error: `${label} must be a number.` }).int(`${label} must be a whole number.`).min(0, `${label} can't be negative.`).max(1_000_000_000);
const money = (label: string) => z.coerce.number({ error: `${label} must be a number.` }).min(0, `${label} can't be negative.`).max(10_000_000);


const upper = (s: string) => s.toUpperCase();

export const payoutSchema = z
  .object({
    upi: text(120).refine((v) => !v || UPI_RE.test(v), "Enter a valid UPI ID, e.g. name@okaxis."),
    bankAccountName: optionalText(120),
    bankAccountNumber: text(30).optional().default("").refine((v) => !v || /^\d{6,20}$/.test(v), "Account number should be 6–20 digits."),
    bankIfsc: text(11).optional().default("").transform(upper).refine((v) => !v || IFSC_RE.test(v), "Enter a valid IFSC code."),
    bankName: optionalText(120),
    pan: text(10).optional().default("").transform(upper).refine((v) => !v || PAN_RE.test(v), "Enter a valid PAN, e.g. ABCDE1234F."),
    gst: text(15).optional().default("").transform(upper).refine((v) => !v || GST_RE.test(v), "Enter a valid 15-character GSTIN."),
  })
  .refine((p) => !p.bankAccountNumber === !p.bankIfsc, { message: "Enter both the bank account number and IFSC, or neither.", path: ["bankIfsc"] });


// The basics needed to review an applicant, nothing more.
// Payout details (UPI / bank / PAN / GST) are added in the Partner Portal
// after approval, before the first withdrawal.
export const applicationSchema = z.object({
  fullName: text(80).min(2, "Please enter your full name."),
  email: z.email("Enter a valid email address.").max(160),
  phone: z.string().trim().regex(PHONE_RE, "Enter a valid phone number."),
  country: text(60).min(2, "Please enter your country.").optional().default("India"),
  state: text(60).min(2, "Please enter your state."),
  city: text(60).min(2, "Please enter your city."),
  primaryPlatform: z.enum(["instagram", "youtube", "facebook", "linkedin", "website", "other"], { error: "Choose your main platform." }),
  profileLink: z.string({ error: "Add a link to your profile or channel." }).trim().max(200).min(3, "Add a link to your profile or channel."),
  otherLink: text(200).optional().default(""),
  followers: count("Followers"),
  averageViews: count("Average views"),
  audienceType: z.enum(AUDIENCE_TYPES, { error: "Choose who mostly follows you." }),
  promotionMethod: z.enum(PROMOTION_METHODS, { error: "Choose how you'll promote EduNivo." }),
  experience: z.enum(EXPERIENCE_LEVELS, { error: "Choose your experience." }),
  about: text(1000).optional().default(""),
  agree: z.literal(true, { error: "Please accept the partner terms." }),
  nickname: z.string().max(0).optional(),
});

export const infoReplySchema = z.object({ token: text(80).min(20), reply: text(2000).min(2, "Please write a reply.") });

// ---- Promo codes ------------------------------------------------------------------

const codeTerms = {
  discountType: z.enum(["flat", "percentage"]),
  discountValue: money("Discount"),
  commissionType: z.enum(["flat", "percentage"]),
  commissionValue: money("Commission"),
  commissionPlan: z.enum(["first_payment", "lifetime"]),
  renewalCommissionValue: money("Renewal commission").nullable().optional().default(null),
  usageLimit: z.coerce.number().int().min(1, "Usage limit must be at least 1.").max(1_000_000).nullable().optional().default(null),
  expiresAt: z.coerce.date({ error: "Enter a valid expiry date." }).nullable().optional().default(null),
  campaignId: nullableId,
  notes: optionalText(1000),
};

const percentCheck = <T extends { discountType: string; discountValue: number; commissionType: string; commissionValue: number; renewalCommissionValue?: number | null }>(t: T) =>
  !(t.discountType === "percentage" && t.discountValue > 100) &&
  !(t.commissionType === "percentage" && (t.commissionValue > 100 || (t.renewalCommissionValue ?? 0) > 100));
const PERCENT_MSG = { message: "Percentages can't be more than 100." };

const codeField = z
  .string()
  .trim()
  .transform(upper)
  .refine((v) => !v || CODE_PATTERN.test(v), "Codes are 3–24 letters, numbers, - or _.");

export const promoCodeCreateSchema = z.object({ code: codeField.optional().default(""), influencerId: nullableId, ...codeTerms }).refine(percentCheck, PERCENT_MSG);

export const promoCodeBulkSchema = z
  .object({
    prefix: z.string().trim().transform(upper).refine((v) => /^[A-Z0-9]{2,12}$/.test(v), "Prefix: 2–12 letters or numbers."),
    count: z.coerce.number().int().min(2, "Create at least 2 codes.").max(100, "Up to 100 codes at a time."),
    influencerId: nullableId,
    ...codeTerms,
  })
  .refine(percentCheck, PERCENT_MSG);

export const promoCodeEditSchema = z.object({ influencerId: nullableId, ...codeTerms }).refine(percentCheck, PERCENT_MSG);

export const approvalSchema = z
  .object({
    code: codeField.refine((v) => v.length > 0, "Enter a promo code."),
    discountType: codeTerms.discountType,
    discountValue: codeTerms.discountValue,
    commissionType: codeTerms.commissionType,
    commissionValue: codeTerms.commissionValue,
    commissionPlan: codeTerms.commissionPlan,
    renewalCommissionValue: codeTerms.renewalCommissionValue,
    campaignId: nullableId,
    expiresAt: codeTerms.expiresAt,
    usageLimit: codeTerms.usageLimit,
    internalNotes: optionalText(2000),
  })
  .refine(percentCheck, PERCENT_MSG);

// ---- Promo code requests (partner asks, Super Admin decides) ----------------------

const futureDate = (label: string) =>
  z.coerce
    .date({ error: `Enter a valid ${label}.` })
    .nullable()
    .optional()
    .default(null)
    .refine((d) => !d || d.getTime() > Date.now() - 86_400_000, `The ${label} can't be in the past.`);

export const codeRequestSchema = z
  .object({
    type: z.enum(CODE_REQUEST_TYPES, { error: "Choose the kind of code you need." }),
    preferredCode: codeField.optional().default(""),
    platform: z.enum(["", ...PLATFORM_OPTIONS.map((p) => p.value)] as [string, ...string[]]).optional().default(""),
    eventName: optionalText(120),
    eventDate: futureDate("event date"),
    discountPercent: z.coerce.number({ error: "Discount must be a number." }).min(0, "Discount can't be negative.").max(100, "Max 100%.").nullable().optional().default(null),
    validUntil: futureDate("end date"),
    expectedSchools: z.coerce.number({ error: "Enter a number." }).int("Whole number only.").min(1, "At least 1 school.").max(10_000).nullable().optional().default(null),
    message: text(1000).min(10, "Tell us how you'll use this code (at least 10 characters)."),
  })
  .superRefine((r, ctx) => {
    const need = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (r.type === "vanity" && !r.preferredCode) need("preferredCode", "Enter the code you'd like.");
    if (r.type === "channel" && !r.platform) need("platform", "Choose the platform.");
    if (r.type === "event" && r.eventName.length < 3) need("eventName", "Name the event.");
    if (r.type === "seasonal" && !r.validUntil) need("validUntil", "Choose when the offer ends.");
    if (r.type === "group" && !r.expectedSchools) need("expectedSchools", "How many schools are in the group?");
  });

export const codeRequestDecisionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    approval: z.object({ code: codeField.refine((v) => v.length > 0, "Enter a promo code."), ...codeTerms }).refine(percentCheck, PERCENT_MSG),
  }),
  z.object({ action: z.literal("reject"), note: text(500).min(3, "Tell the partner why.") }),
]);

// ---- Campaigns --------------------------------------------------------------------

export const campaignSchema = z
  .object({
    name: text(100).min(2, "Name the campaign."),
    description: optionalText(2000),
    startDate: z.coerce.date({ error: "Choose a start date." }),
    endDate: z.coerce.date({ error: "Choose an end date." }),
    influencerIds: z.array(objectId).max(500).optional().default([]),
    promoCodeIds: z.array(objectId).max(500).optional().default([]),
  })
  .refine((c) => c.endDate.getTime() >= c.startDate.getTime(), { message: "The end date must be after the start date.", path: ["endDate"] });

// ---- Settings / portal ------------------------------------------------------------

export const settingsSchema = z
  .object({
    applicationsOpen: z.boolean(),
    referralWindowDays: z.coerce.number().int().min(1).max(365),
    minWithdrawal: z.coerce.number().min(1).max(1_000_000),
    autoApproveCommissions: z.boolean(),
    campaignEndingAlertDays: z.coerce.number().int().min(1).max(60),
    defaultCommissionType: z.enum(["flat", "percentage"]),
    defaultCommissionValue: money("Default commission"),
    defaultCommissionPlan: z.enum(["first_payment", "lifetime"]),
    defaultDiscountType: z.enum(["flat", "percentage"]),
    defaultDiscountValue: money("Default discount"),
  })
  .refine((s) => !(s.defaultCommissionType === "percentage" && s.defaultCommissionValue > 100) && !(s.defaultDiscountType === "percentage" && s.defaultDiscountValue > 100), PERCENT_MSG);

export const registrationSchema = z.object({
  schoolName: text(120).min(2, "Please enter your school name."),
  contactName: text(80).min(2, "Please enter your name."),
  email: z.email("Enter a valid email address.").max(160),
  phone: z.string().trim().regex(INDIAN_MOBILE_RE, "Enter a valid 10-digit mobile number."),
  city: text(80).min(2, "Please enter your city."),
  students: z.enum(STUDENT_RANGES, { error: "Choose the number of students." }),
  ref: optionalText(40),
  visitorId: optionalText(64),
  nickname: z.string().max(0).optional(),
});

export const withdrawSchema = z.object({
  amount: z.coerce.number({ error: "Enter an amount." }).positive("Enter an amount."),
  method: z.enum(["upi", "bank"]),
  note: optionalText(500),
});

export const loginSchema = z.object({ email: z.email("Enter a valid email address."), password: z.string().min(1, "Enter your password.").max(200) });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(128)
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Include at least one letter and one number."),
});

export const profileSchema = z.object({ phone: z.string().trim().regex(PHONE_RE, "Enter a valid phone number."), payout: payoutSchema });
