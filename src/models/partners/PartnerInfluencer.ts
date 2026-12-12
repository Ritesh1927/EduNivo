import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import bcrypt from "bcryptjs";
import { PARTNER_PLATFORMS, payoutSchema, socialsSchema, type IPartnerPayout, type IPartnerSocials, type PartnerPlatform } from "./PartnerApplication";

// An approved partner (creator / influencer). Has its own login to the
// Partner Portal, completely separate from school and Super Admin accounts.

export interface IPartnerInfluencer extends Document {
  name: string;
  email: string;
  phone: string;
  password: string;
  country: string;
  state: string;
  city: string;
  primaryPlatform: PartnerPlatform;
  socials: IPartnerSocials;
  followers: number;
  payout: IPartnerPayout;
  applicationId: Types.ObjectId | null;
  status: "active" | "inactive";
  /** Bumped on password reset / deactivation so older portal tokens stop working. */
  tokenVersion: number;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
}

const influencerSchema = new Schema<IPartnerInfluencer>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: "", trim: true },
    password: { type: String, required: true, select: false },
    country: { type: String, default: "India" },
    state: { type: String, default: "" },
    city: { type: String, default: "" },
    primaryPlatform: { type: String, enum: PARTNER_PLATFORMS, default: "instagram" },
    socials: { type: socialsSchema, default: () => ({}) },
    followers: { type: Number, default: 0 },
    payout: { type: payoutSchema, default: () => ({}) },
    applicationId: { type: Schema.Types.ObjectId, ref: "PartnerApplication", default: null },
    status: { type: String, enum: ["active", "inactive"], default: "active", index: true },
    tokenVersion: { type: Number, default: 0 },
    mustChangePassword: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "partner_influencers" },
);

influencerSchema.pre<IPartnerInfluencer>("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 12);
});

influencerSchema.methods.comparePassword = function (candidate: string) {
  return bcrypt.compare(candidate, this.password);
};

export const PartnerInfluencer: Model<IPartnerInfluencer> =
  mongoose.models.PartnerInfluencer || mongoose.model<IPartnerInfluencer>("PartnerInfluencer", influencerSchema);
