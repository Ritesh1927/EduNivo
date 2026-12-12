import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// A partner's balances. Only ever changed through lib/partners/wallet.ts,
// with atomic $inc updates that also write a ledger row, so the numbers
// always reconcile with PartnerWalletTransaction.
//
//   pending   commissions waiting for Super Admin approval
//   available approved commissions the partner can withdraw
//   onHold    amount inside open withdrawal requests
//   totalEarned / totalWithdrawn  lifetime totals

export interface IPartnerWallet extends Document {
  influencerId: Types.ObjectId;
  pending: number;
  available: number;
  onHold: number;
  totalEarned: number;
  totalWithdrawn: number;
  updatedAt: Date;
}

const walletSchema = new Schema<IPartnerWallet>(
  {
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", required: true, unique: true },
    pending: { type: Number, default: 0 },
    available: { type: Number, default: 0 },
    onHold: { type: Number, default: 0 },
    totalEarned: { type: Number, default: 0 },
    totalWithdrawn: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "partner_wallets" },
);

export const PartnerWallet: Model<IPartnerWallet> =
  mongoose.models.PartnerWallet || mongoose.model<IPartnerWallet>("PartnerWallet", walletSchema);

export const WALLET_TXN_KINDS = ["commission_credit", "withdrawal_hold", "withdrawal_release", "withdrawal_paid"] as const;
export type WalletTxnKind = (typeof WALLET_TXN_KINDS)[number];

export interface IPartnerWalletTransaction extends Document {
  influencerId: Types.ObjectId;
  kind: WalletTxnKind;
  direction: "credit" | "debit";
  amount: number;
  /** Available balance right after this entry. */
  availableAfter: number;
  refId: Types.ObjectId | null;
  description: string;
  createdAt: Date;
}

const walletTxnSchema = new Schema<IPartnerWalletTransaction>(
  {
    influencerId: { type: Schema.Types.ObjectId, ref: "PartnerInfluencer", required: true },
    kind: { type: String, enum: WALLET_TXN_KINDS, required: true },
    direction: { type: String, enum: ["credit", "debit"], required: true },
    amount: { type: Number, required: true, min: 0 },
    availableAfter: { type: Number, default: 0 },
    refId: { type: Schema.Types.ObjectId, default: null },
    description: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "partner_wallet_transactions" },
);

walletTxnSchema.index({ influencerId: 1, createdAt: -1 });

export const PartnerWalletTransaction: Model<IPartnerWalletTransaction> =
  mongoose.models.PartnerWalletTransaction || mongoose.model<IPartnerWalletTransaction>("PartnerWalletTransaction", walletTxnSchema);
