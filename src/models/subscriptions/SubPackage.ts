import mongoose, { Schema, type Document, type Model } from "mongoose";
import { PACKAGE_COLORS, PACKAGE_STATUSES, type PackageColor, type PackageStatus } from "@/lib/subscriptions/options";

// Package templates (collection sub_packages). featureKeys is the
// package_features list, kept in display order (the builder's drag & drop
// order). Prices here are list prices; a school's negotiated price lives in
// SubSchoolPricing / SubSchoolSubscription.

export interface ISubPackage extends Document {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  color: PackageColor;
  monthlyPrice: number;
  yearlyPrice: number;
  featureKeys: string[];
  status: PackageStatus;
  isPopular: boolean;
  /** Optional user cap shown on the plan card (null = unlimited). */
  maxUsers: number | null;
  sortOrder: number;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubPackage>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    tagline: { type: String, default: "" },
    description: { type: String, default: "" },
    color: { type: String, enum: PACKAGE_COLORS, default: "blue" },
    monthlyPrice: { type: Number, default: 0, min: 0 },
    yearlyPrice: { type: Number, default: 0, min: 0 },
    featureKeys: { type: [String], default: [] },
    status: { type: String, enum: PACKAGE_STATUSES, default: "draft" },
    isPopular: { type: Boolean, default: false },
    maxUsers: { type: Number, default: null },
    sortOrder: { type: Number, default: 0 },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "sub_packages" },
);

export const SubPackage: Model<ISubPackage> = mongoose.models.SubPackage || mongoose.model<ISubPackage>("SubPackage", schema);
