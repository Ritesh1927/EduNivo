import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// A school admin asking to move to another package (collection sub_upgrade_requests).

export interface ISubUpgradeRequest extends Document {
  schoolId: Types.ObjectId;
  schoolName: string;
  fromPackageId: Types.ObjectId | null;
  fromPackageName: string;
  toPackageId: Types.ObjectId;
  toPackageName: string;
  billingCycle: "monthly" | "yearly";
  message: string;
  requestedByName: string;
  status: "open" | "done" | "declined";
  handledByName: string;
  handledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubUpgradeRequest>(
  {
    schoolId: { type: Schema.Types.ObjectId, required: true, index: true },
    schoolName: { type: String, default: "" },
    fromPackageId: { type: Schema.Types.ObjectId, default: null },
    fromPackageName: { type: String, default: "" },
    toPackageId: { type: Schema.Types.ObjectId, required: true },
    toPackageName: { type: String, default: "" },
    billingCycle: { type: String, enum: ["monthly", "yearly"], default: "yearly" },
    message: { type: String, default: "" },
    requestedByName: { type: String, default: "" },
    status: { type: String, enum: ["open", "done", "declined"], default: "open" },
    handledByName: { type: String, default: "" },
    handledAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "sub_upgrade_requests" },
);
schema.index({ status: 1, createdAt: -1 });

export const SubUpgradeRequest: Model<ISubUpgradeRequest> = mongoose.models.SubUpgradeRequest || mongoose.model<ISubUpgradeRequest>("SubUpgradeRequest", schema);
