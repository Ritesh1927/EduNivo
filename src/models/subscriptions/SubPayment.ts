import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/subscriptions/options";

// Money received (collection sub_transactions) -- online (Razorpay,
// signature/webhook verified) or recorded manually by a Super Admin.

export interface ISubPayment extends Document {
  txnNo: string;
  schoolId: Types.ObjectId;
  schoolName: string;
  purpose: "addon" | "subscription" | "renewal";
  orderId: Types.ObjectId | null;
  orderNo: string;
  invoiceId: Types.ObjectId | null;
  invoiceNo: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  reference: string;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  status: "captured" | "refunded";
  verifiedBy: "signature" | "webhook" | "manual";
  recordedByName: string;
  paidAt: Date;
  refundedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubPayment>(
  {
    txnNo: { type: String, required: true, unique: true },
    schoolId: { type: Schema.Types.ObjectId, required: true },
    schoolName: { type: String, default: "" },
    purpose: { type: String, enum: ["addon", "subscription", "renewal"], default: "addon" },
    orderId: { type: Schema.Types.ObjectId, default: null },
    orderNo: { type: String, default: "" },
    invoiceId: { type: Schema.Types.ObjectId, default: null },
    invoiceNo: { type: String, default: "" },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR" },
    method: { type: String, enum: PAYMENT_METHODS, default: "razorpay" },
    reference: { type: String, default: "" },
    gatewayOrderId: { type: String, default: "" },
    gatewayPaymentId: { type: String, default: null },
    status: { type: String, enum: ["captured", "refunded"], default: "captured" },
    verifiedBy: { type: String, enum: ["signature", "webhook", "manual"], default: "manual" },
    recordedByName: { type: String, default: "" },
    paidAt: { type: Date, default: Date.now },
    refundedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "sub_transactions" },
);
schema.index({ schoolId: 1, paidAt: -1 });
schema.index({ paidAt: -1 });
// A Razorpay payment can only ever be recorded once.
schema.index({ gatewayPaymentId: 1 }, { unique: true, partialFilterExpression: { gatewayPaymentId: { $type: "string" } } });
schema.index({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: "objectId" } } });

export const SubPayment: Model<ISubPayment> = mongoose.models.SubPayment || mongoose.model<ISubPayment>("SubPayment", schema);
