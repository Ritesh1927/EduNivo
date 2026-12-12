import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// A partner promo code. The same code powers the referral link
// (/register?ref=CODE) and can be typed in by a Super Admin when
// registering a school. Discount is what the school gets; commission is
// what the partner earns on that school's payments.

export type AmountType = "flat" | "percentage";
/** first_payment: commission on the first paid license only. lifetime: also on every renewal. */
export type CommissionPlan = "first_payment" | "lifetime";

export interface IPartnerPromoCode extends Document {
  code: string;
  influencerId: Types.ObjectId | null;
  campaignId: Types.ObjectId | null;
  discountType: AmountType;
  discountValue: number;
  commissionType: AmountType;
  commissionValue: number;
  commissionPlan: CommissionPlan;
  /** Renewal rate for lifetime codes (same type as commissionType). Null = same as commissionValue. */
  renewalCommissionValue: number | null;
  /** Null = unlimited. Counts schools registered with the code. */
  usageLimit: number | null;
  usedCount: number;
  /** Null = never expires. */
  expiresAt: Date | null;
  status: "active" | "disabled" | "expired";
  notes: string;
  createdBy: Types.ObjectId | null;
  createdByName: string;
  expiredNotifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const promoCodeSchema = new Schema<IPartnerPromoCode>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", default: null, index: true },
    campaignId: { type: Schema.Types.ObjectId, ref: "PartnerCampaign", default: null, index: true },
    discountType: { type: String, enum: ["flat", "percentage"], default: "percentage" },
    discountValue: { type: Number, default: 0, min: 0 },
    commissionType: { type: String, enum: ["flat", "percentage"], default: "percentage" },
    commissionValue: { type: Number, default: 0, min: 0 },
    commissionPlan: { type: String, enum: ["first_payment", "lifetime"], default: "first_payment" },
    renewalCommissionValue: { type: Number, default: null, min: 0 },
    usageLimit: { type: Number, default: null, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, default: null },
    status: { type: String, enum: ["active", "disabled", "expired"], default: "active", index: true },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "SuperAdmin", default: null },
    createdByName: { type: String, default: "" },
    expiredNotifiedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "partner_promo_codes" },
);

promoCodeSchema.index({ createdAt: -1 });
promoCodeSchema.index({ status: 1, expiresAt: 1 });

export const PartnerPromoCode: Model<IPartnerPromoCode> =
  mongoose.models.PartnerPromoCode || mongoose.model<IPartnerPromoCode>("PartnerPromoCode", promoCodeSchema);
