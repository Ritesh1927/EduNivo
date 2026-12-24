import mongoose, { Schema, type Document, type Model } from "mongoose";

// Module-wide settings, a single document (collection sub_settings).

export interface ISubSettings extends Document<string> {
  /** Off by default: when on, schools with a subscription only see the modules it licenses. */
  enforceFeatureAccess: boolean;
  allowAddonPurchase: boolean;
  taxPercent: number;
  taxLabel: string;
  invoicePrefix: string;
  paymentTermsDays: number;
  renewalWindowDays: number;
  seller: { name: string; legalName: string; address: string; gstin: string; email: string; phone: string };
  invoiceFooter: string;
  updatedByName: string;
  /** Catalog seed version applied (see ensureCatalog). */
  catalogVersion: number;
  updatedAt: Date;
}

const schema = new Schema<ISubSettings>(
  {
    _id: { type: String, default: "global" },
    enforceFeatureAccess: { type: Boolean, default: false },
    allowAddonPurchase: { type: Boolean, default: true },
    taxPercent: { type: Number, default: 18, min: 0, max: 50 },
    taxLabel: { type: String, default: "GST" },
    invoicePrefix: { type: String, default: "EDU" },
    paymentTermsDays: { type: Number, default: 15, min: 0, max: 120 },
    renewalWindowDays: { type: Number, default: 15, min: 0, max: 90 },
    seller: { name: String, legalName: String, address: String, gstin: String, email: String, phone: String },
    invoiceFooter: { type: String, default: "" },
    updatedByName: { type: String, default: "" },
    catalogVersion: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: false, updatedAt: true }, collection: "sub_settings" },
);

export const SubSettings: Model<ISubSettings> = mongoose.models.SubSettings || mongoose.model<ISubSettings>("SubSettings", schema);
