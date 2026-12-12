import type { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { PartnerWallet, PartnerWalletTransaction, type WalletTxnKind } from "@/models/partners/PartnerWallet";
import { PartnerCommission } from "@/models/partners/PartnerCommission";
import { PartnerWithdrawRequest, type IPartnerWithdrawRequest } from "@/models/partners/PartnerWithdrawRequest";
import { PartnerInfluencer, type IPartnerInfluencer } from "@/models/partners/PartnerInfluencer";
import { PartnerError } from "./http";
import { roundMoney } from "./codes";
import { getPartnerSettings, nextNumber } from "./settings";
import { notifyAdmins, notifyInfluencer } from "./notify";
import { sendWithdrawalUpdateEmail } from "./emails";

// The only code that moves partner money. Every balance change is a single
// conditional $inc (so concurrent requests can't overdraw) followed by a
// ledger row. Status changes are guarded by their current status, so a
// double-click or two admins acting at once can't apply anything twice.

type Id = Types.ObjectId | string;

const inr = (n: number) => `₹${roundMoney(n).toLocaleString("en-IN")}`;

export async function ensureWallet(influencerId: Id) {
  await connectDB();
  return PartnerWallet.findOneAndUpdate({ influencerId }, { $setOnInsert: { influencerId } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });
}

async function ledger(influencerId: Id, kind: WalletTxnKind, direction: "credit" | "debit", amount: number, availableAfter: number, refId: Id | null, description: string) {
  await PartnerWalletTransaction.create({ influencerId, kind, direction, amount: roundMoney(amount), availableAfter: roundMoney(availableAfter), refId, description });
}

const historyEntry = <S extends string>(status: S, byName: string, note = "") => ({ status, at: new Date(), byName, note });

// ---- Commissions -----------------------------------------------------------------

/** A new commission starts as pending money in the wallet. */
export async function addPendingCommission(influencerId: Id, amount: number) {
  await PartnerWallet.findOneAndUpdate({ influencerId }, { $inc: { pending: roundMoney(amount) } }, { upsert: true, setDefaultsOnInsert: true });
}

export async function approveCommission(commissionId: Id, byName: string) {
  const c = await PartnerCommission.findOneAndUpdate(
    { _id: commissionId, status: "pending" },
    { $set: { status: "approved", approvedAt: new Date() }, $push: { history: historyEntry("approved", byName) } },
    { returnDocument: "after" },
  );
  if (!c) throw new PartnerError("This commission was already processed.", 409);
  const wallet = await PartnerWallet.findOneAndUpdate(
    { influencerId: c.influencerId },
    { $inc: { pending: -c.amount, available: c.amount, totalEarned: c.amount } },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
  );
  await ledger(c.influencerId, "commission_credit", "credit", c.amount, wallet.available, c._id, `Commission for ${c.schoolName} (${c.kind === "renewal" ? "renewal" : "first payment"})`);
  await notifyInfluencer(c.influencerId, { type: "commission_approved", title: `${inr(c.amount)} commission approved`, body: `${c.schoolName} · now available to withdraw.`, link: "/partner/earnings" });
  return c;
}

export async function rejectCommission(commissionId: Id, byName: string, reason: string) {
  const c = await PartnerCommission.findOneAndUpdate(
    { _id: commissionId, status: "pending" },
    { $set: { status: "rejected" }, $push: { history: historyEntry("rejected", byName, reason) } },
    { returnDocument: "after" },
  );
  if (!c) throw new PartnerError("Only pending commissions can be rejected.", 409);
  await PartnerWallet.findOneAndUpdate({ influencerId: c.influencerId }, { $inc: { pending: -c.amount } });
  await notifyInfluencer(c.influencerId, { type: "commission_rejected", title: `Commission for ${c.schoolName} was not approved`, body: reason, link: "/partner/earnings" });
  return c;
}

// ---- Withdrawals -----------------------------------------------------------------

export async function requestWithdrawal(influencer: IPartnerInfluencer, input: { amount: number; method: "upi" | "bank"; note: string }) {
  const settings = await getPartnerSettings();
  const amount = roundMoney(input.amount);
  if (!(amount >= settings.minWithdrawal)) throw new PartnerError(`The minimum withdrawal is ${inr(settings.minWithdrawal)}.`);
  const payout = influencer.payout;
  if (input.method === "upi" && !payout?.upi) throw new PartnerError("Add your UPI ID in your profile first.");
  if (input.method === "bank" && !(payout?.bankAccountNumber && payout?.bankIfsc)) throw new PartnerError("Add your bank account number and IFSC in your profile first.");

  const open = await PartnerWithdrawRequest.exists({ influencerId: influencer._id, status: { $in: ["pending", "approved"] } });
  if (open) throw new PartnerError("You already have a withdrawal in progress. Wait for it to be paid before requesting another.", 409);

  // Atomic: only succeeds if the balance still covers the amount.
  const wallet = await PartnerWallet.findOneAndUpdate(
    { influencerId: influencer._id, available: { $gte: amount } },
    { $inc: { available: -amount, onHold: amount } },
    { returnDocument: "after" },
  );
  if (!wallet) throw new PartnerError("The amount is more than your available balance.");

  let request: IPartnerWithdrawRequest;
  try {
    request = await PartnerWithdrawRequest.create({
      requestNo: await nextNumber("WD"),
      influencerId: influencer._id,
      amount,
      method: input.method,
      payout: payout ?? {},
      note: input.note,
      history: [historyEntry("pending", influencer.name, input.note)],
    });
  } catch (err) {
    await PartnerWallet.updateOne({ influencerId: influencer._id }, { $inc: { available: amount, onHold: -amount } });
    throw err;
  }
  await ledger(influencer._id, "withdrawal_hold", "debit", amount, wallet.available, request._id, `Withdrawal ${request.requestNo} requested`);
  await notifyAdmins({ type: "withdrawal_request", title: `Withdrawal request: ${inr(amount)}`, body: `${influencer.name} · ${request.requestNo}`, link: "/super-admin/partners/withdrawals" });
  return request;
}

async function influencerContact(influencerId: Id) {
  return PartnerInfluencer.findById(influencerId).select("name email").lean();
}

export async function approveWithdrawal(id: Id, byName: string, note: string) {
  const w = await PartnerWithdrawRequest.findOneAndUpdate(
    { _id: id, status: "pending" },
    { $set: { status: "approved", adminNote: note, processedAt: new Date() }, $push: { history: historyEntry("approved", byName, note) } },
    { returnDocument: "after" },
  );
  if (!w) throw new PartnerError("Only pending requests can be approved.", 409);
  await notifyInfluencer(w.influencerId, { type: "withdrawal_approved", title: `Withdrawal ${w.requestNo} approved`, body: `${inr(w.amount)} will be paid shortly.`, link: "/partner/earnings" });
  const who = await influencerContact(w.influencerId);
  if (who) await sendWithdrawalUpdateEmail(who.email, { name: who.name, requestNo: w.requestNo, amount: inr(w.amount), status: "approved", note });
  return w;
}

export async function rejectWithdrawal(id: Id, byName: string, note: string) {
  const w = await PartnerWithdrawRequest.findOneAndUpdate(
    { _id: id, status: { $in: ["pending", "approved"] } },
    { $set: { status: "rejected", adminNote: note, processedAt: new Date() }, $push: { history: historyEntry("rejected", byName, note) } },
    { returnDocument: "after" },
  );
  if (!w) throw new PartnerError("This request can no longer be rejected.", 409);
  const wallet = await PartnerWallet.findOneAndUpdate({ influencerId: w.influencerId }, { $inc: { available: w.amount, onHold: -w.amount } }, { returnDocument: "after" });
  await ledger(w.influencerId, "withdrawal_release", "credit", w.amount, wallet?.available ?? 0, w._id, `Withdrawal ${w.requestNo} rejected, amount returned`);
  await notifyInfluencer(w.influencerId, { type: "withdrawal_rejected", title: `Withdrawal ${w.requestNo} was not approved`, body: note || "The amount is back in your available balance.", link: "/partner/earnings" });
  const who = await influencerContact(w.influencerId);
  if (who) await sendWithdrawalUpdateEmail(who.email, { name: who.name, requestNo: w.requestNo, amount: inr(w.amount), status: "rejected", note });
  return w;
}

export async function markWithdrawalPaid(id: Id, byName: string, transactionRef: string, note: string) {
  const w = await PartnerWithdrawRequest.findOneAndUpdate(
    { _id: id, status: "approved" },
    { $set: { status: "paid", transactionRef, paidAt: new Date(), ...(note ? { adminNote: note } : {}) }, $push: { history: historyEntry("paid", byName, note || `Ref ${transactionRef}`) } },
    { returnDocument: "after" },
  );
  if (!w) throw new PartnerError("Approve the request before marking it paid.", 409);
  const wallet = await PartnerWallet.findOneAndUpdate({ influencerId: w.influencerId }, { $inc: { onHold: -w.amount, totalWithdrawn: w.amount } }, { returnDocument: "after" });
  await ledger(w.influencerId, "withdrawal_paid", "debit", w.amount, wallet?.available ?? 0, w._id, `Paid out · ref ${transactionRef}`);
  await settleCommissions(w.influencerId, w.amount);
  await notifyInfluencer(w.influencerId, { type: "withdrawal_paid", title: `${inr(w.amount)} paid to your account`, body: `Ref ${transactionRef}`, link: "/partner/earnings" });
  const who = await influencerContact(w.influencerId);
  if (who) await sendWithdrawalUpdateEmail(who.email, { name: who.name, requestNo: w.requestNo, amount: inr(w.amount), status: "paid", note, transactionRef });
  return w;
}

/** Marks approved commissions as paid, oldest first, up to the amount paid out. */
async function settleCommissions(influencerId: Id, paid: number) {
  let remaining = roundMoney(paid);
  const open = await PartnerCommission.find({ influencerId, status: "approved" }).sort({ approvedAt: 1, _id: 1 }).select("amount paidAmount").lean();
  const ops = [];
  for (const c of open) {
    if (remaining <= 0) break;
    const due = roundMoney(c.amount - (c.paidAmount || 0));
    const take = Math.min(due, remaining);
    remaining = roundMoney(remaining - take);
    const fully = take >= due;
    ops.push({
      updateOne: {
        filter: { _id: c._id },
        update: fully
          ? { $set: { paidAmount: c.amount, status: "paid" as const, paidAt: new Date() }, $push: { history: historyEntry("paid", "System", "Settled by payout") } }
          : { $inc: { paidAmount: take } },
      },
    });
  }
  if (ops.length) await PartnerCommission.bulkWrite(ops);
}
