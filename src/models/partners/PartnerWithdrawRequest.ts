import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import { payoutSchema, type IPartnerPayout } from "./PartnerApplication";

// A partner's payout request: pending -> approved -> paid (with the bank /
// UPI transaction reference), or rejected. Every step is kept in history.

export const WITHDRAW_STATUSES = ["pending", "approved", "rejected", "paid"] as const;
export type WithdrawStatus = (typeof WITHDRAW_STATUSES)[number];

export interface IWithdrawHistory {
  status: WithdrawStatus;
  at: Date;
  byName: string;
  note: string;
}

export interface IPartnerWithdrawRequest extends Document {
  requestNo: string;
  influencerId: Types.ObjectId;
  amount: number;
  method: "upi" | "bank";
  /** Payout details as they were when the request was made. */
  payout: IPartnerPayout;
  note: string;
  status: WithdrawStatus;
  adminNote: string;
  transactionRef: string;
  history: IWithdrawHistory[];
  processedAt: Date | null;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const withdrawSchema = new Schema<IPartnerWithdrawRequest>(
  {
    requestNo: { type: String, required: true, unique: true },
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", required: true },
    amount: { type: Number, required: true, min: 1 },
    method: { type: String, enum: ["upi", "bank"], required: true },
    payout: { type: payoutSchema, default: () => ({}) },
    note: { type: String, default: "" },
    status: { type: String, enum: WITHDRAW_STATUSES, default: "pending" },
    adminNote: { type: String, default: "" },
    transactionRef: { type: String, default: "" },
    history: {
      type: [
        new Schema<IWithdrawHistory>(
          { status: { type: String, enum: WITHDRAW_STATUSES }, at: { type: Date, default: Date.now }, byName: String, note: String },
          { _id: false },
        ),
      ],
      default: [],
    },
    processedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "partner_withdraw_requests" },
);

withdrawSchema.index({ influencerId: 1, createdAt: -1 });
withdrawSchema.index({ status: 1, createdAt: -1 });

export const PartnerWithdrawRequest: Model<IPartnerWithdrawRequest> =
  mongoose.models.PartnerWithdrawRequest || mongoose.model<IPartnerWithdrawRequest>("PartnerWithdrawRequest", withdrawSchema);
