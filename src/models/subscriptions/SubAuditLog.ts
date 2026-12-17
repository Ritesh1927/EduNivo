import mongoose, { Schema, type Document, type Model } from "mongoose";

// Every change made in Subscription Management (collection sub_audit_logs).

export interface ISubAuditLog extends Document {
  actorId: string;
  actorName: string;
  actorRole: "superadmin" | "schooladmin" | "system";
  action: string;
  entity: string;
  entityId: string;
  summary: string;
  meta: Record<string, unknown>;
  ip: string;
  createdAt: Date;
}

const schema = new Schema<ISubAuditLog>(
  {
    actorId: { type: String, default: "" },
    actorName: { type: String, default: "" },
    actorRole: { type: String, enum: ["superadmin", "schooladmin", "system"], default: "system" },
    action: { type: String, required: true },
    entity: { type: String, required: true },
    entityId: { type: String, default: "" },
    summary: { type: String, default: "" },
    meta: { type: Schema.Types.Mixed, default: {} },
    ip: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "sub_audit_logs" },
);
schema.index({ createdAt: -1 });
schema.index({ entity: 1, createdAt: -1 });

export const SubAuditLog: Model<ISubAuditLog> = mongoose.models.SubAuditLog || mongoose.model<ISubAuditLog>("SubAuditLog", schema);
