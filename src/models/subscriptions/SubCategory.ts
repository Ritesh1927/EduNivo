import mongoose, { Schema, type Document, type Model } from "mongoose";
import { CATEGORY_TONES, type CategoryTone } from "@/lib/subscriptions/options";

// Feature categories, managed by the Super Admin (collection sub_feature_categories).

export interface ISubCategory extends Document {
  key: string;
  name: string;
  description: string;
  color: CategoryTone;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubCategory>(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    color: { type: String, enum: CATEGORY_TONES, default: "indigo" },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "sub_feature_categories" },
);

export const SubCategory: Model<ISubCategory> = mongoose.models.SubCategory || mongoose.model<ISubCategory>("SubCategory", schema);
