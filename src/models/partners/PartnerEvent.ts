import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// Append-only funnel log. Every step is its own row (a click, a
// registration request, a school created, a trial, a payment, a renewal),
// so analytics are plain aggregations and history is never rewritten.

export const PARTNER_EVENT_TYPES = ["click", "registration", "school_created", "trial_started", "subscription_purchased", "renewal"] as const;
export type PartnerEventType = (typeof PARTNER_EVENT_TYPES)[number];

export type AttributionSource = "referral_link" | "promo_code" | "email_match";

export interface IPartnerEvent extends Document {
  type: PartnerEventType;
  influencerId: Types.ObjectId | null;
  promoCodeId: Types.ObjectId | null;
  code: string;
  campaignId: Types.ObjectId | null;
  schoolId: Types.ObjectId | null;
  registrationId: Types.ObjectId | null;
  visitorId: string;
  /** Payment events: the amount the school paid (INR). */
  amount: number;
  source: AttributionSource | "";
  createdAt: Date;
}

const eventSchema = new Schema<IPartnerEvent>(
  {
    type: { type: String, enum: PARTNER_EVENT_TYPES, required: true },
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", default: null },
    promoCodeId: { type: Schema.Types.ObjectId, ref: "PartnerPromoCode", default: null },
    code: { type: String, default: "" },
    campaignId: { type: Schema.Types.ObjectId, ref: "PartnerCampaign", default: null },
    schoolId: { type: Schema.Types.ObjectId, ref: "School", default: null },
    registrationId: { type: Schema.Types.ObjectId, ref: "PartnerRegistration", default: null },
    visitorId: { type: String, default: "" },
    amount: { type: Number, default: 0 },
    source: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "partner_events" },
);

eventSchema.index({ type: 1, createdAt: -1 });
eventSchema.index({ influencerId: 1, type: 1, createdAt: -1 });
eventSchema.index({ promoCodeId: 1, type: 1 });
eventSchema.index({ campaignId: 1, type: 1 });
eventSchema.index({ schoolId: 1, type: 1 });

export const PartnerEvent: Model<IPartnerEvent> =
  mongoose.models.PartnerEvent || mongoose.model<IPartnerEvent>("PartnerEvent", eventSchema);
