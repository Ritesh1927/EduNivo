import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { AmountType, CommissionPlan } from "./PartnerPromoCode";

// Single settings document for the Partner Program (key "global"), plus a
// tiny counter collection for human-friendly numbers (APP-2026-0001...).

export interface IPartnerSettings extends Document {
  key: string;
  applicationsOpen: boolean;
  /** How long a referral link is remembered (cookie) after a click. */
  referralWindowDays: number;
  minWithdrawal: number;
  autoApproveCommissions: boolean;
  campaignEndingAlertDays: number;
  defaultCommissionType: AmountType;
  defaultCommissionValue: number;
  defaultCommissionPlan: CommissionPlan;
  defaultDiscountType: AmountType;
  defaultDiscountValue: number;
  lastHousekeepingAt: Date | null;
}

const settingsSchema = new Schema<IPartnerSettings>(
  {
    key: { type: String, required: true, unique: true, default: "global" },
    applicationsOpen: { type: Boolean, default: true },
    referralWindowDays: { type: Number, default: 30, min: 1, max: 365 },
    minWithdrawal: { type: Number, default: 500, min: 1 },
    autoApproveCommissions: { type: Boolean, default: false },
    campaignEndingAlertDays: { type: Number, default: 3, min: 1, max: 60 },
    defaultCommissionType: { type: String, enum: ["flat", "percentage"], default: "percentage" },
    defaultCommissionValue: { type: Number, default: 20, min: 0 },
    defaultCommissionPlan: { type: String, enum: ["first_payment", "lifetime"], default: "first_payment" },
    defaultDiscountType: { type: String, enum: ["flat", "percentage"], default: "percentage" },
    defaultDiscountValue: { type: Number, default: 10, min: 0 },
    lastHousekeepingAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "partner_settings" },
);

export const PartnerSettings: Model<IPartnerSettings> =
  mongoose.models.PartnerSettings || mongoose.model<IPartnerSettings>("PartnerSettings", settingsSchema);

interface IPartnerCounter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<IPartnerCounter>({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } }, { collection: "partner_counters", versionKey: false });

export const PartnerCounter: Model<IPartnerCounter> =
  mongoose.models.PartnerCounter || mongoose.model<IPartnerCounter>("PartnerCounter", counterSchema);
