import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import { CODE_REQUEST_STATUSES, CODE_REQUEST_TYPES, type CodeRequestType } from "@/lib/partners/options";

// A partner asking for an extra promo code from the Partner Portal.
// Nothing changes for the partner until a Super Admin approves it, which
// creates a normal PartnerPromoCode with the terms the admin chose.

export interface IPartnerCodeRequest extends Document {
  requestNo: string;
  influencerId: Types.ObjectId;
  type: CodeRequestType;
  preferredCode: string;
  platform: string;
  eventName: string;
  eventDate: Date | null;
  /** The discount the partner would like schools to get (percent). A suggestion only. */
  discountPercent: number | null;
  validUntil: Date | null;
  expectedSchools: number | null;
  message: string;
  status: (typeof CODE_REQUEST_STATUSES)[number];
  adminNote: string;
  promoCodeId: Types.ObjectId | null;
  code: string;
  reviewedByName: string;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const codeRequestSchema = new Schema<IPartnerCodeRequest>(
  {
    requestNo: { type: String, required: true, unique: true },
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", required: true },
    type: { type: String, enum: CODE_REQUEST_TYPES, required: true },
    preferredCode: { type: String, default: "", uppercase: true, trim: true },
    platform: { type: String, default: "" },
    eventName: { type: String, default: "" },
    eventDate: { type: Date, default: null },
    discountPercent: { type: Number, default: null, min: 0, max: 100 },
    validUntil: { type: Date, default: null },
    expectedSchools: { type: Number, default: null, min: 1 },
    message: { type: String, default: "" },
    status: { type: String, enum: CODE_REQUEST_STATUSES, default: "pending" },
    adminNote: { type: String, default: "" },
    promoCodeId: { type: Schema.Types.ObjectId, ref: "PartnerPromoCode", default: null },
    code: { type: String, default: "" },
    reviewedByName: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "partner_code_requests" },
);

codeRequestSchema.index({ influencerId: 1, createdAt: -1 });
codeRequestSchema.index({ status: 1, createdAt: -1 });

export const PartnerCodeRequest: Model<IPartnerCodeRequest> =
  mongoose.models.PartnerCodeRequest || mongoose.model<IPartnerCodeRequest>("PartnerCodeRequest", codeRequestSchema);
