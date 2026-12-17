import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/subscriptions/options";

// Add-on orders (collection sub_addon_orders). items is the order_items
// list. kind "invoice" = a school paying a due subscription invoice online.

export interface ISubOrderItem {
  featureKey: string;
  name: string;
  billingCycle: string;
  unitPrice: number;
}

export interface ISubOrderEvent {
  status: string;
  at: Date;
  by: string;
  note: string;
}

export interface ISubOrder extends Document {
  orderNo: string;
  kind: "addon" | "invoice";
  schoolId: Types.ObjectId;
  schoolName: string;
  schoolEmail: string;
  items: ISubOrderItem[];
  invoiceId: Types.ObjectId | null;
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  total: number;
  currency: string;
  status: OrderStatus;
  gateway: "razorpay" | "manual";
  razorpayOrderId: string | null;
  razorpayPaymentId: string;
  paymentId: Types.ObjectId | null;
  timeline: ISubOrderEvent[];
  placedByName: string;
  activatedAt: Date | null;
  cancelReason: string;
  lastError: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubOrder>(
  {
    orderNo: { type: String, required: true, unique: true },
    kind: { type: String, enum: ["addon", "invoice"], default: "addon" },
    schoolId: { type: Schema.Types.ObjectId, required: true },
    schoolName: { type: String, default: "" },
    schoolEmail: { type: String, default: "" },
    items: {
      type: [{ _id: false, featureKey: String, name: String, billingCycle: String, unitPrice: Number }],
      default: [],
    },
    invoiceId: { type: Schema.Types.ObjectId, default: null },
    subtotal: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    currency: { type: String, default: "INR" },
    status: { type: String, enum: ORDER_STATUSES, default: "pending" },
    gateway: { type: String, enum: ["razorpay", "manual"], default: "manual" },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: "" },
    paymentId: { type: Schema.Types.ObjectId, default: null },
    timeline: { type: [{ _id: false, status: String, at: Date, by: String, note: String }], default: [] },
    placedByName: { type: String, default: "" },
    activatedAt: { type: Date, default: null },
    cancelReason: { type: String, default: "" },
    lastError: { type: String, default: "" },
  },
  { timestamps: true, collection: "sub_addon_orders" },
);
schema.index({ schoolId: 1, createdAt: -1 });
schema.index({ status: 1, createdAt: -1 });
schema.index({ razorpayOrderId: 1 }, { unique: true, partialFilterExpression: { razorpayOrderId: { $type: "string" } } });

export const SubOrder: Model<ISubOrder> = mongoose.models.SubOrder || mongoose.model<ISubOrder>("SubOrder", schema);
