import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import { INVOICE_KINDS, INVOICE_STATUSES, type InvoiceStatus } from "@/lib/subscriptions/options";

// Tax invoices for subscriptions and add-ons (collection sub_invoices).
// Seller and buyer details are copied in at issue time so an invoice never
// changes after it's issued.

export interface ISubInvoiceLine {
  description: string;
  detail: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface ISubInvoice extends Document {
  invoiceNo: string;
  kind: (typeof INVOICE_KINDS)[number];
  schoolId: Types.ObjectId;
  billTo: { name: string; email: string; phone: string; address: string };
  seller: { name: string; legalName: string; address: string; gstin: string; email: string; phone: string };
  lines: ISubInvoiceLine[];
  subtotal: number;
  discount: number;
  taxPercent: number;
  taxAmount: number;
  total: number;
  currency: string;
  status: InvoiceStatus;
  issuedAt: Date;
  dueDate: Date | null;
  paidAt: Date | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  subscriptionId: Types.ObjectId | null;
  orderId: Types.ObjectId | null;
  paymentId: Types.ObjectId | null;
  notes: string;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ISubInvoice>(
  {
    invoiceNo: { type: String, required: true, unique: true },
    kind: { type: String, enum: INVOICE_KINDS, default: "addon" },
    schoolId: { type: Schema.Types.ObjectId, required: true },
    billTo: { name: String, email: String, phone: String, address: String },
    seller: { name: String, legalName: String, address: String, gstin: String, email: String, phone: String },
    lines: {
      type: [{ _id: false, description: String, detail: String, quantity: Number, unitPrice: Number, amount: Number }],
      default: [],
    },
    subtotal: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    currency: { type: String, default: "INR" },
    status: { type: String, enum: INVOICE_STATUSES, default: "due" },
    issuedAt: { type: Date, default: Date.now },
    dueDate: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },
    subscriptionId: { type: Schema.Types.ObjectId, default: null },
    orderId: { type: Schema.Types.ObjectId, default: null },
    paymentId: { type: Schema.Types.ObjectId, default: null },
    notes: { type: String, default: "" },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true, collection: "sub_invoices" },
);
schema.index({ schoolId: 1, issuedAt: -1 });
schema.index({ status: 1, issuedAt: -1 });
schema.index({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: "objectId" }, kind: "addon" } });

export const SubInvoice: Model<ISubInvoice> = mongoose.models.SubInvoice || mongoose.model<ISubInvoice>("SubInvoice", schema);
