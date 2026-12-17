import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import { LICENSE_SOURCES, LICENSE_STATUSES, type LicenseStatus } from "@/lib/subscriptions/options";

// One licensed add-on feature for one school (collection sub_licenses).
// endDate null = one-time (lifetime) purchase.

export interface ISubLicense extends Document {
  licenseNo: string;
  schoolId: Types.ObjectId;
  schoolName: string;
  featureKey: string;
  featureName: string;
  source: (typeof LICENSE_SOURCES)[number];
  billingCycle: string;
  price: number;
  startDate: Date;
  endDate: Date | null;
  status: LicenseStatus;
  orderId: Types.ObjectId | null;
  orderNo: string;
  paymentId: Types.ObjectId | null;
  transactionNo: string;
  invoiceId: Types.ObjectId | null;
  invoiceNo: string;
  renewedFromId: Types.ObjectId | null;
  note: string;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubLicense>(
  {
    licenseNo: { type: String, required: true, unique: true },
    schoolId: { type: Schema.Types.ObjectId, required: true },
    schoolName: { type: String, default: "" },
    featureKey: { type: String, required: true },
    featureName: { type: String, default: "" },
    source: { type: String, enum: LICENSE_SOURCES, default: "addon" },
    billingCycle: { type: String, default: "monthly" },
    price: { type: Number, default: 0 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    status: { type: String, enum: LICENSE_STATUSES, default: "active" },
    orderId: { type: Schema.Types.ObjectId, default: null },
    orderNo: { type: String, default: "" },
    paymentId: { type: Schema.Types.ObjectId, default: null },
    transactionNo: { type: String, default: "" },
    invoiceId: { type: Schema.Types.ObjectId, default: null },
    invoiceNo: { type: String, default: "" },
    renewedFromId: { type: Schema.Types.ObjectId, default: null },
    note: { type: String, default: "" },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true, collection: "sub_licenses" },
);
schema.index({ schoolId: 1, featureKey: 1, status: 1 });
schema.index({ status: 1, endDate: 1 });
// One license per feature per order -- makes re-running activation safe.
schema.index({ orderId: 1, featureKey: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: "objectId" } } });

export const SubLicense: Model<ISubLicense> = mongoose.models.SubLicense || mongoose.model<ISubLicense>("SubLicense", schema);
