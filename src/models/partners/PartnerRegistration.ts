import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// A school's "register my school" request from the public /register page,
// usually arriving through a partner's referral link. A Super Admin then
// creates the school as usual; matching the admin email converts it.

export interface IPartnerRegistration extends Document {
  schoolName: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  students: string;
  code: string;
  promoCodeId: Types.ObjectId | null;
  influencerId: Types.ObjectId | null;
  campaignId: Types.ObjectId | null;
  visitorId: string;
  status: "new" | "converted";
  schoolId: Types.ObjectId | null;
  ipAddress: string;
  createdAt: Date;
  updatedAt: Date;
}

const registrationSchema = new Schema<IPartnerRegistration>(
  {
    schoolName: { type: String, required: true, trim: true },
    contactName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    city: { type: String, default: "", trim: true },
    students: { type: String, default: "" },
    code: { type: String, default: "" },
    promoCodeId: { type: Schema.Types.ObjectId, ref: "PartnerPromoCode", default: null },
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", default: null, index: true },
    campaignId: { type: Schema.Types.ObjectId, ref: "PartnerCampaign", default: null },
    visitorId: { type: String, default: "" },
    status: { type: String, enum: ["new", "converted"], default: "new" },
    schoolId: { type: Schema.Types.ObjectId, ref: "School", default: null },
    ipAddress: { type: String, default: "" },
  },
  { timestamps: true, collection: "partner_registrations" },
);

registrationSchema.index({ email: 1, status: 1 });
registrationSchema.index({ createdAt: -1 });

export const PartnerRegistration: Model<IPartnerRegistration> =
  mongoose.models.PartnerRegistration || mongoose.model<IPartnerRegistration>("PartnerRegistration", registrationSchema);
