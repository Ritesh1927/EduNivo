import mongoose, { Schema, type Document, type Model } from "mongoose";

// Website enquiries from the public homepage: demo requests and newsletter
// sign-ups. Stored so no lead is lost even if the notification email fails.
export interface ILead extends Document {
  kind: "demo" | "newsletter" | "contact";
  schoolName: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  students: string;
  message: string;
  ipAddress: string;
  userAgent: string;
  /** Follow-up stage, set by a Super Admin. Older records without it count as "new". */
  status: LeadStatus;
  notes: string;
  handledByName: string;
  statusUpdatedAt: Date | null;
  createdAt: Date;
}

export const LEAD_STATUSES = ["new", "contacted", "demo_scheduled", "converted", "closed"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

const leadSchema = new Schema<ILead>(
  {
    kind: { type: String, enum: ["demo", "newsletter", "contact"], required: true },
    schoolName: { type: String, default: "" },
    contactPerson: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, required: true, lowercase: true, trim: true },
    city: { type: String, default: "" },
    students: { type: String, default: "" },
    message: { type: String, default: "" },
    ipAddress: { type: String, default: "" },
    userAgent: { type: String, default: "" },
    status: { type: String, enum: LEAD_STATUSES, default: "new" },
    notes: { type: String, default: "" },
    handledByName: { type: String, default: "" },
    statusUpdatedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

leadSchema.index({ kind: 1, createdAt: -1 });
leadSchema.index({ status: 1, kind: 1 });

export const Lead: Model<ILead> = mongoose.models.Lead || mongoose.model<ILead>("Lead", leadSchema);
