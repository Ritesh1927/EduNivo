import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import { SUBSCRIPTION_CYCLES, SUBSCRIPTION_STATUSES, SUB_PAYMENT_STATUSES, type SubPaymentStatus, type SubscriptionCycle, type SubscriptionStatus } from "@/lib/subscriptions/options";

// A school's current package (collection sub_school_subscriptions), one
// per school. featureKeys is a snapshot of the package at assignment, so a
// later edit to the package template never silently changes what a school
// already bought; extraFeatureKeys are features granted on top by the
// Super Admin (custom deals).

export interface ISubSchoolSubscription extends Document {
  schoolId: Types.ObjectId;
  schoolName: string;
  schoolEmail: string;
  packageId: Types.ObjectId;
  packageName: string;
  billingCycle: SubscriptionCycle;
  months: number;
  originalPrice: number;
  negotiatedPrice: number;
  discountAmount: number;
  discountPercent: number;
  startDate: Date;
  renewalDate: Date;
  status: SubscriptionStatus;
  paymentStatus: SubPaymentStatus;
  featureKeys: string[];
  extraFeatureKeys: string[];
  autoRenew: boolean;
  notes: string;
  assignedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubSchoolSubscription>(
  {
    schoolId: { type: Schema.Types.ObjectId, required: true, unique: true },
    schoolName: { type: String, default: "" },
    schoolEmail: { type: String, default: "" },
    packageId: { type: Schema.Types.ObjectId, ref: "SubPackage", required: true },
    packageName: { type: String, default: "" },
    billingCycle: { type: String, enum: SUBSCRIPTION_CYCLES, default: "yearly" },
    months: { type: Number, default: 12, min: 1 },
    originalPrice: { type: Number, default: 0, min: 0 },
    negotiatedPrice: { type: Number, default: 0, min: 0 },
    discountAmount: { type: Number, default: 0 },
    discountPercent: { type: Number, default: 0 },
    startDate: { type: Date, required: true },
    renewalDate: { type: Date, required: true },
    status: { type: String, enum: SUBSCRIPTION_STATUSES, default: "active" },
    paymentStatus: { type: String, enum: SUB_PAYMENT_STATUSES, default: "pending" },
    featureKeys: { type: [String], default: [] },
    extraFeatureKeys: { type: [String], default: [] },
    autoRenew: { type: Boolean, default: false },
    notes: { type: String, default: "" },
    assignedByName: { type: String, default: "" },
  },
  { timestamps: true, collection: "sub_school_subscriptions" },
);
schema.index({ status: 1, renewalDate: 1 });
schema.index({ packageId: 1 });

export const SubSchoolSubscription: Model<ISubSchoolSubscription> =
  mongoose.models.SubSchoolSubscription || mongoose.model<ISubSchoolSubscription>("SubSchoolSubscription", schema);
