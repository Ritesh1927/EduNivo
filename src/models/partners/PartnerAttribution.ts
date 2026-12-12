import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AmountType, CommissionPlan } from "./PartnerPromoCode";
import type { AttributionSource } from "./PartnerEvent";

// Which partner brought which school -- one row per school, written once
// when the school is registered. The commission terms are snapshotted
// here, so later edits to the promo code only affect new schools, never
// what an existing partner was promised.

export interface IAttributionTerms {
  commissionType: AmountType;
  commissionValue: number;
  commissionPlan: CommissionPlan;
  renewalCommissionValue: number | null;
}

export interface IPartnerAttribution extends Document {
  schoolId: Types.ObjectId;
  schoolName: string;
  influencerId: Types.ObjectId | null;
  promoCodeId: Types.ObjectId;
  code: string;
  campaignId: Types.ObjectId | null;
  registrationId: Types.ObjectId | null;
  source: AttributionSource;
  terms: IAttributionTerms;
  discountType: AmountType;
  discountValue: number;
  paymentsCount: number;
  totalRevenue: number;
  firstPaidAt: Date | null;
  lastPaidAt: Date | null;
  createdAt: Date;
}

const attributionSchema = new Schema<IPartnerAttribution>(
  {
    schoolId: { type: Schema.Types.ObjectId, ref: "School", required: true, unique: true },
    schoolName: { type: String, default: "" },
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", default: null, index: true },
    promoCodeId: { type: Schema.Types.ObjectId, ref: "PartnerPromoCode", required: true, index: true },
    code: { type: String, required: true },
    campaignId: { type: Schema.Types.ObjectId, ref: "PartnerCampaign", default: null },
    registrationId: { type: Schema.Types.ObjectId, ref: "PartnerRegistration", default: null },
    source: { type: String, enum: ["referral_link", "promo_code", "email_match"], required: true },
    terms: {
      commissionType: { type: String, enum: ["flat", "percentage"], required: true },
      commissionValue: { type: Number, required: true },
      commissionPlan: { type: String, enum: ["first_payment", "lifetime"], required: true },
      renewalCommissionValue: { type: Number, default: null },
    },
    discountType: { type: String, enum: ["flat", "percentage"], default: "percentage" },
    discountValue: { type: Number, default: 0 },
    paymentsCount: { type: Number, default: 0 },
    totalRevenue: { type: Number, default: 0 },
    firstPaidAt: { type: Date, default: null },
    lastPaidAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "partner_attributions" },
);

export const PartnerAttribution: Model<IPartnerAttribution> =
  mongoose.models.PartnerAttribution || mongoose.model<IPartnerAttribution>("PartnerAttribution", attributionSchema);
