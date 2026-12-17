import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// Per-school subscription timeline (collection sub_subscription_history).

export interface ISubHistory extends Document {
  schoolId: Types.ObjectId;
  action: string;
  summary: string;
  meta: Record<string, unknown>;
  byName: string;
  byRole: "superadmin" | "schooladmin" | "system";
  createdAt: Date;
}

const schema = new Schema<ISubHistory>(
  {
    schoolId: { type: Schema.Types.ObjectId, required: true },
    action: { type: String, required: true },
    summary: { type: String, default: "" },
    meta: { type: Schema.Types.Mixed, default: {} },
    byName: { type: String, default: "" },
    byRole: { type: String, enum: ["superadmin", "schooladmin", "system"], default: "system" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "sub_subscription_history" },
);
schema.index({ schoolId: 1, createdAt: -1 });

export const SubHistory: Model<ISubHistory> = mongoose.models.SubHistory || mongoose.model<ISubHistory>("SubHistory", schema);
