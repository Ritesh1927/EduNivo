import mongoose, { Schema, type Document, type Model } from "mongoose";
import { FEATURE_STATUSES, FEATURE_VISIBILITY, type FeatureStatus, type FeatureVisibility } from "@/lib/subscriptions/options";

// Feature Catalog (collection sub_features). Packages are built from these
// keys; add-ons are sold from them. Nothing here is hardcoded at runtime --
// the default catalog is only a one-time seed the Super Admin can edit.

export interface ISubFeature extends Document {
  key: string;
  name: string;
  description: string;
  /** "Learn more" bullet points shown to schools. */
  highlights: string[];
  /** Key of a SubCategory. */
  category: string;
  icon: string;
  /** One-time ("lifetime") price; 0 = not sold one-time. */
  defaultPrice: number;
  monthlyPrice: number;
  yearlyPrice: number;
  status: FeatureStatus;
  visibility: FeatureVisibility;
  /** Feature keys this one needs. */
  dependencies: string[];
  /** Legacy (v1): module presets; superseded by pagePaths / apiPaths. */
  moduleKeys: string[];
  /** Dashboard page prefixes this feature unlocks (e.g. /dashboard/exams). */
  pagePaths: string[];
  /** API prefixes this feature unlocks (e.g. /api/exams); blocked server-side without it. */
  apiPaths: string[];
  /** Core features are part of every package and never sold alone. */
  isCore: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubFeature>(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    highlights: { type: [String], default: [] },
    category: { type: String, default: "core", trim: true },
    icon: { type: String, default: "Sparkles" },
    defaultPrice: { type: Number, default: 0, min: 0 },
    monthlyPrice: { type: Number, default: 0, min: 0 },
    yearlyPrice: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: FEATURE_STATUSES, default: "active" },
    visibility: { type: String, enum: FEATURE_VISIBILITY, default: "public" },
    dependencies: { type: [String], default: [] },
    moduleKeys: { type: [String], default: [] },
    pagePaths: { type: [String], default: [] },
    apiPaths: { type: [String], default: [] },
    isCore: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "sub_features" },
);
schema.index({ category: 1, sortOrder: 1 });

export const SubFeature: Model<ISubFeature> = mongoose.models.SubFeature || mongoose.model<ISubFeature>("SubFeature", schema);
