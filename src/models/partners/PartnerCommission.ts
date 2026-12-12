import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AmountType } from "./PartnerPromoCode";

// One commission per partner-attributed payment. pending -> approved
// (credited to the wallet) -> paid (settled by a withdrawal), or rejected.

export const COMMISSION_STATUSES = ["pending", "approved", "rejected", "paid"] as const;
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];

export interface ICommissionHistory {
  status: CommissionStatus;
  at: Date;
  byName: string;
  note: string;
}

export interface IPartnerCommission extends Document {
  influencerId: Types.ObjectId;
  schoolId: Types.ObjectId;
  schoolName: string;
  promoCodeId: Types.ObjectId;
  code: string;
  campaignId: Types.ObjectId | null;
  attributionId: Types.ObjectId;
  eventId: Types.ObjectId;
  kind: "first_payment" | "renewal";
  baseAmount: number;
  commissionType: AmountType;
  rate: number;
  amount: number;
  /** How much of this commission a paid withdrawal has settled so far. */
  paidAmount: number;
  status: CommissionStatus;
  history: ICommissionHistory[];
  approvedAt: Date | null;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const commissionSchema = new Schema<IPartnerCommission>(
  {
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", required: true },
    schoolId: { type: Schema.Types.ObjectId, ref: "School", required: true },
    schoolName: { type: String, default: "" },
    promoCodeId: { type: Schema.Types.ObjectId, ref: "PartnerPromoCode", required: true },
    code: { type: String, default: "" },
    campaignId: { type: Schema.Types.ObjectId, ref: "PartnerCampaign", default: null },
    attributionId: { type: Schema.Types.ObjectId, ref: "PartnerAttribution", required: true },
    // One commission per payment event, enforced by the database.
    eventId: { type: Schema.Types.ObjectId, ref: "PartnerEvent", required: true, unique: true },
    kind: { type: String, enum: ["first_payment", "renewal"], required: true },
    baseAmount: { type: Number, required: true, min: 0 },
    commissionType: { type: String, enum: ["flat", "percentage"], required: true },
    rate: { type: Number, required: true, min: 0 },
    amount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: COMMISSION_STATUSES, default: "pending" },
    history: {
      type: [
        new Schema<ICommissionHistory>(
          { status: { type: String, enum: COMMISSION_STATUSES }, at: { type: Date, default: Date.now }, byName: String, note: String },
          { _id: false },
        ),
      ],
      default: [],
    },
    approvedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "partner_commissions" },
);

commissionSchema.index({ influencerId: 1, status: 1, approvedAt: 1 });
commissionSchema.index({ status: 1, createdAt: -1 });

export const PartnerCommission: Model<IPartnerCommission> =
  mongoose.models.PartnerCommission || mongoose.model<IPartnerCommission>("PartnerCommission", commissionSchema);
