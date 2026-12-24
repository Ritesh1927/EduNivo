import mongoose, { Schema, type Document, type Model } from "mongoose";
import { PACKAGE_STATUSES, PACKAGE_VISIBILITY, type PackageStatus, type PackageVisibility } from "@/lib/subscriptions/options";

// Package templates (collection sub_packages). featureKeys is the
// package_features list, kept in display order (the builder's drag & drop
// order). Prices here are list prices; a school's negotiated price lives in
// SubSchoolPricing / SubSchoolSubscription.

export interface ISubPackage extends Document {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  /** A preset colour name or a custom #rrggbb. */
  color: string;
  /** Card bullet points. */
  highlights: string[];
  /** Ribbon text, e.g. "Most popular" ("" = none). */
  badge: string;
  /** Lucide icon name, used when no image is uploaded. */
  icon: string;
  /** Uploaded icon as a small data: URL ("" = none). */
  iconImage: string;
  /** Call-to-action button text on plan cards. */
  ctaLabel: string;
  /** Internal notes for the EduNivo team (never shown to schools). */
  notes: string;
  /** public = shown to schools on Compare plans; private = assign-only. */
  visibility: PackageVisibility;
  monthlyPrice: number;
  yearlyPrice: number;
  featureKeys: string[];
  status: PackageStatus;
  isPopular: boolean;
  /** Legacy (v1), unused: packages are never limited by headcount. */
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
    color: { type: String, default: "blue", trim: true },
    highlights: { type: [String], default: [] },
    badge: { type: String, default: "" },
    icon: { type: String, default: "Sparkles" },
    iconImage: { type: String, default: "" },
    ctaLabel: { type: String, default: "" },
    notes: { type: String, default: "" },
    visibility: { type: String, enum: PACKAGE_VISIBILITY, default: "public" },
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
