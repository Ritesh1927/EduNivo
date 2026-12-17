import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// In-app notices for the subscription module (collection sub_notifications).
// audience "school" = shown on that school's My Subscription page;
// "admin" = the Super Admin subscription dashboard feed.

export interface ISubNotification extends Document {
  audience: "school" | "admin";
  schoolId: Types.ObjectId | null;
  type: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: Date;
}

const schema = new Schema<ISubNotification>(
  {
    audience: { type: String, enum: ["school", "admin"], required: true },
    schoolId: { type: Schema.Types.ObjectId, default: null },
    type: { type: String, default: "info" },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    link: { type: String, default: "" },
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "sub_notifications" },
);
schema.index({ audience: 1, schoolId: 1, createdAt: -1 });

export const SubNotification: Model<ISubNotification> =
  mongoose.models.SubNotification || mongoose.model<ISubNotification>("SubNotification", schema);
