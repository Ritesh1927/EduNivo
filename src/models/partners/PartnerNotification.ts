import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// In-app notifications for the Partner module only. "influencer" rows
// belong to one partner; "admin" rows are shared by every Super Admin
// (readBy tracks who has seen them).

export interface IPartnerNotification extends Document {
  audience: "influencer" | "admin";
  influencerId: Types.ObjectId | null;
  type: string;
  title: string;
  body: string;
  link: string;
  readAt: Date | null;
  readBy: Types.ObjectId[];
  createdAt: Date;
}

const notificationSchema = new Schema<IPartnerNotification>(
  {
    audience: { type: String, enum: ["influencer", "admin"], required: true },
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", default: null },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    link: { type: String, default: "" },
    readAt: { type: Date, default: null },
    readBy: [{ type: Schema.Types.ObjectId, ref: "SuperAdmin" }],
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "partner_notifications" },
);

notificationSchema.index({ audience: 1, influencerId: 1, createdAt: -1 });

export const PartnerNotification: Model<IPartnerNotification> =
  mongoose.models.PartnerNotification || mongoose.model<IPartnerNotification>("PartnerNotification", notificationSchema);
