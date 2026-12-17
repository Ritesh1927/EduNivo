import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// School-specific add-on price (collection sub_feature_pricing). Overrides
// the catalog price of one feature for one school in the Add-on Store.

export interface ISubFeaturePricing extends Document {
  schoolId: Types.ObjectId;
  featureKey: string;
  monthlyPrice: number;
  yearlyPrice: number;
  defaultPrice: number;
  validUntil: Date | null;
  notes: string;
  updatedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubFeaturePricing>(
  {
    schoolId: { type: Schema.Types.ObjectId, required: true },
    featureKey: { type: String, required: true },
    monthlyPrice: { type: Number, required: true, min: 0 },
    yearlyPrice: { type: Number, required: true, min: 0 },
    defaultPrice: { type: Number, default: 0, min: 0 },
    validUntil: { type: Date, default: null },
    notes: { type: String, default: "" },
    updatedByName: { type: String, default: "" },
  },
  { timestamps: true, collection: "sub_feature_pricing" },
);
schema.index({ schoolId: 1, featureKey: 1 }, { unique: true });

export const SubFeaturePricing: Model<ISubFeaturePricing> =
  mongoose.models.SubFeaturePricing || mongoose.model<ISubFeaturePricing>("SubFeaturePricing", schema);
