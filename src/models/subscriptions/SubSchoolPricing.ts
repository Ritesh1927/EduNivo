import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// Negotiated package price for one school (collection sub_school_pricing).
// The same package can cost a different amount for every school; this is
// the price the Super Admin agreed with that school.

export interface ISubSchoolPricing extends Document {
  /** The school's tenant id (the school admin account's _id, = auth.schoolId). */
  schoolId: Types.ObjectId;
  packageId: Types.ObjectId;
  monthlyPrice: number;
  yearlyPrice: number;
  validUntil: Date | null;
  notes: string;
  updatedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubSchoolPricing>(
  {
    schoolId: { type: Schema.Types.ObjectId, required: true },
    packageId: { type: Schema.Types.ObjectId, ref: "SubPackage", required: true },
    monthlyPrice: { type: Number, required: true, min: 0 },
    yearlyPrice: { type: Number, required: true, min: 0 },
    validUntil: { type: Date, default: null },
    notes: { type: String, default: "" },
    updatedByName: { type: String, default: "" },
  },
  { timestamps: true, collection: "sub_school_pricing" },
);
schema.index({ schoolId: 1, packageId: 1 }, { unique: true });

export const SubSchoolPricing: Model<ISubSchoolPricing> =
  mongoose.models.SubSchoolPricing || mongoose.model<ISubSchoolPricing>("SubSchoolPricing", schema);
