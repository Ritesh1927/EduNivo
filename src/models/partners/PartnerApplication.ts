import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// Partner Program: a creator's application to become an EduNivo partner.
// Public submissions land here as "pending"; only a Super Admin moves them
// on. Lives in its own collection and is never read by the school ERP.

export const APPLICATION_STATUSES = ["pending", "info_requested", "approved", "rejected"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const PARTNER_PLATFORMS = ["instagram", "youtube", "facebook", "linkedin", "website", "other"] as const;
export type PartnerPlatform = (typeof PARTNER_PLATFORMS)[number];

export interface IPartnerSocials {
  instagram: string;
  youtube: string;
  facebook: string;
  linkedin: string;
  website: string;
}

export interface IPartnerPayout {
  upi: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankName: string;
  pan: string;
  gst: string;
}

export interface IInfoRequest {
  message: string;
  requestedAt: Date;
  requestedByName: string;
  reply: string;
  repliedAt: Date | null;
}

export interface IPartnerApplication extends Document {
  applicationNo: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  state: string;
  city: string;
  primaryPlatform: PartnerPlatform;
  socials: IPartnerSocials;
  followers: number;
  averageViews: number;
  audienceType: string;
  promotionMethod: string;
  experience: string;
  monthlyReach: number;
  /** Optional "about your content" note from the applicant. */
  about: string;
  payout: IPartnerPayout;
  agreedAt: Date;
  status: ApplicationStatus;
  /** Capability token for the applicant's status page (never sent to admins' lists). */
  accessToken: string;
  infoRequests: IInfoRequest[];
  internalNotes: string;
  rejectionReason: string;
  reviewedBy: Types.ObjectId | null;
  reviewedByName: string;
  reviewedAt: Date | null;
  influencerId: Types.ObjectId | null;
  ipAddress: string;
  userAgent: string;
  createdAt: Date;
  updatedAt: Date;
}

export const socialsSchema = new Schema<IPartnerSocials>(
  {
    instagram: { type: String, default: "", trim: true },
    youtube: { type: String, default: "", trim: true },
    facebook: { type: String, default: "", trim: true },
    linkedin: { type: String, default: "", trim: true },
    website: { type: String, default: "", trim: true },
  },
  { _id: false },
);

export const payoutSchema = new Schema<IPartnerPayout>(
  {
    upi: { type: String, default: "", trim: true },
    bankAccountName: { type: String, default: "", trim: true },
    bankAccountNumber: { type: String, default: "", trim: true },
    bankIfsc: { type: String, default: "", trim: true, uppercase: true },
    bankName: { type: String, default: "", trim: true },
    pan: { type: String, default: "", trim: true, uppercase: true },
    gst: { type: String, default: "", trim: true, uppercase: true },
  },
  { _id: false },
);

const infoRequestSchema = new Schema<IInfoRequest>(
  {
    message: { type: String, required: true },
    requestedAt: { type: Date, default: Date.now },
    requestedByName: { type: String, default: "" },
    reply: { type: String, default: "" },
    repliedAt: { type: Date, default: null },
  },
  { _id: false },
);

const applicationSchema = new Schema<IPartnerApplication>(
  {
    applicationNo: { type: String, required: true, unique: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    country: { type: String, default: "India", trim: true },
    state: { type: String, default: "", trim: true },
    city: { type: String, default: "", trim: true },
    primaryPlatform: { type: String, enum: PARTNER_PLATFORMS, default: "instagram" },
    socials: { type: socialsSchema, default: () => ({}) },
    followers: { type: Number, default: 0, min: 0 },
    averageViews: { type: Number, default: 0, min: 0 },
    audienceType: { type: String, default: "", trim: true },
    promotionMethod: { type: String, default: "", trim: true },
    experience: { type: String, default: "", trim: true },
    monthlyReach: { type: Number, default: 0, min: 0 },
    about: { type: String, default: "", trim: true },
    payout: { type: payoutSchema, default: () => ({}) },
    agreedAt: { type: Date, required: true },
    status: { type: String, enum: APPLICATION_STATUSES, default: "pending", index: true },
    accessToken: { type: String, required: true, select: false },
    infoRequests: { type: [infoRequestSchema], default: [] },
    internalNotes: { type: String, default: "" },
    rejectionReason: { type: String, default: "" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "SuperAdmin", default: null },
    reviewedByName: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", default: null },
    ipAddress: { type: String, default: "" },
    userAgent: { type: String, default: "" },
  },
  { timestamps: true, collection: "partner_applications" },
);

applicationSchema.index({ email: 1, status: 1 });
applicationSchema.index({ createdAt: -1 });

export const PartnerApplication: Model<IPartnerApplication> =
  mongoose.models.PartnerApplication || mongoose.model<IPartnerApplication>("PartnerApplication", applicationSchema);
