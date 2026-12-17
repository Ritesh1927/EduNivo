import crypto from "crypto";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { getRazorpayInstance } from "@/lib/razorpay";
import { Admin } from "@/models/Admin";
import { SubFeature } from "@/models/subscriptions/SubFeature";
import { SubOrder, type ISubOrder } from "@/models/subscriptions/SubOrder";
import { SubPayment, type ISubPayment } from "@/models/subscriptions/SubPayment";
import { SubInvoice, type ISubInvoice } from "@/models/subscriptions/SubInvoice";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { SubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";
import { SubError } from "./http";
import type { Actor, SchoolActor } from "./auth";
import {
  audit, cyclePrice, featurePricesFor, getSubSettings, history, nextInvoiceNo, nextNo, notifySchool, notifySubAdmins, schoolAccess,
} from "./core";
import { sendAddonActivatedEmail, sendAdminOrderEmail } from "./emails";
import { addMonths, CYCLE_LABELS, PAYMENT_METHOD_LABELS, roundMoney, type AddonCycle, type PaymentMethod } from "./options";

// Add-on orders: cart -> order -> Razorpay -> verified payment -> invoice +
// licenses -> features live. Every step after payment is idempotent, so a
// browser callback and the Razorpay webhook arriving together (or a retry
// after a crash) never double-charge, double-invoice or double-license.

function event(status: string, by: string, note = "") {
  return { status, at: new Date(), by, note };
}

function totals(subtotal: number, taxPercent: number) {
  const s = roundMoney(subtotal);
  const tax = roundMoney((s * taxPercent) / 100);
  return { subtotal: s, taxPercent, taxAmount: tax, total: roundMoney(s + tax) };
}

function licenseEnd(start: Date, cycle: string): Date | null {
  if (cycle === "lifetime") return null;
  return addMonths(start, cycle === "yearly" ? 12 : 1);
}

/** Razorpay is optional: without keys, orders wait for a manual payment recorded by a Super Admin. */
export function razorpayEnabled(): boolean {
  return !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

async function openGatewayOrder(order: ISubOrder) {
  const razorpay = getRazorpayInstance();
  if (!razorpay) return null;
  const rp = await razorpay.orders.create({
    amount: Math.round(order.total * 100),
    currency: "INR",
    receipt: order.orderNo,
    notes: { kind: "edunivo_subscription", subOrderId: String(order._id), orderNo: order.orderNo, schoolId: String(order.schoolId) },
  });
  order.razorpayOrderId = rp.id;
  order.gateway = "razorpay";
  order.status = "payment_pending";
  order.timeline.push(event("payment_pending", "System", "Waiting for online payment"));
  await order.save();
  return { orderId: rp.id, amount: Number(rp.amount), currency: rp.currency, keyId: process.env.RAZORPAY_KEY_ID as string };
}

// ---- Create ---------------------------------------------------------------

export async function createAddonOrder(actor: SchoolActor, items: { featureKey: string; cycle: AddonCycle }[]) {
  await connectDB();
  const settings = await getSubSettings();
  if (!settings.allowAddonPurchase) throw new SubError("Add-on purchases are paused right now. Please contact EduNivo support.", 403);

  const keys = [...new Set(items.map((i) => i.featureKey))];
  if (keys.length !== items.length) throw new SubError("Each feature can only be in the cart once.");

  const [features, access, pendingCount] = await Promise.all([
    SubFeature.find({ key: { $in: keys } }).lean(),
    schoolAccess(actor.schoolId),
    SubOrder.countDocuments({ schoolId: actor.schoolId, status: { $in: ["pending", "payment_pending"] }, createdAt: { $gte: new Date(Date.now() - 86_400_000) } }),
  ]);
  if (pendingCount >= 10) throw new SubError("You have too many unpaid orders today. Pay or cancel one first.", 429);
  if (features.length !== keys.length) throw new SubError("One of these features is no longer available.", 404);

  const owned = new Set(access.featureKeys);
  const inPackage = new Set([...(access.subscription?.featureKeys || []), ...(access.subscription?.extraFeatureKeys || [])]);
  const activeLicenses = await SubLicense.find({ schoolId: actor.schoolId, featureKey: { $in: keys }, status: "active" }).select("featureKey endDate").lean();
  const renewWindow = settings.renewalWindowDays * 86_400_000;

  for (const f of features) {
    if (f.status !== "active" || f.visibility !== "public" || f.isCore) throw new SubError(`${f.name} can't be bought as an add-on.`);
    if (inPackage.has(f.key)) throw new SubError(`${f.name} is already included in your plan.`);
    const lic = activeLicenses.find((l) => l.featureKey === f.key);
    if (lic && (!lic.endDate || new Date(lic.endDate).getTime() - Date.now() > renewWindow)) {
      throw new SubError(`${f.name} is already active${lic.endDate ? ` until ${new Date(lic.endDate).toLocaleDateString("en-IN")}` : ""}.`, 409);
    }
    const missing = (f.dependencies || []).filter((d) => !owned.has(d) && !keys.includes(d));
    if (missing.length) {
      const names = await SubFeature.find({ key: { $in: missing } }).select("name").lean();
      throw new SubError(`${f.name} needs ${names.map((n) => n.name).join(", ") || missing.join(", ")}. Add it to your cart too.`);
    }
  }

  const prices = await featurePricesFor(actor.schoolId, features);
  const lines = items.map((i) => {
    const f = features.find((x) => x.key === i.featureKey)!;
    const p = prices.get(f.key)!;
    if (i.cycle === "lifetime" && !(p.defaultPrice > 0)) throw new SubError(`${f.name} isn't sold as a one-time purchase.`);
    return { featureKey: f.key, name: f.name, billingCycle: i.cycle, unitPrice: cyclePrice(p, i.cycle) };
  });
  const t = totals(lines.reduce((s, l) => s + l.unitPrice, 0), settings.taxPercent);
  if (t.total < 1) throw new SubError("The order total must be at least ₹1.");

  const admin = await Admin.findById(actor.schoolId).select("schoolName email").lean();
  const order = await SubOrder.create({
    orderNo: await nextNo("ORD"),
    kind: "addon",
    schoolId: actor.schoolId,
    schoolName: admin?.schoolName || actor.schoolName,
    schoolEmail: admin?.email || actor.email,
    items: lines,
    ...t,
    status: "pending",
    gateway: "manual",
    placedByName: actor.name,
    timeline: [event("pending", actor.name, "Order placed")],
  });

  let checkout = null;
  try {
    checkout = await openGatewayOrder(order);
  } catch (err) {
    console.error("[subscriptions] Razorpay order failed", err);
    order.lastError = "Could not start online payment.";
    await order.save();
  }

  await audit(actor, "order.created", "order", String(order._id), `${order.orderNo} · ${lines.map((l) => l.name).join(", ")}`, { total: t.total });
  await notifySubAdmins({ type: "order_created", title: `New add-on order from ${order.schoolName}`, body: `${order.orderNo} · ${lines.map((l) => l.name).join(", ")}`, link: `/super-admin/subscriptions/orders?open=${order._id}`, schoolId: actor.schoolId });
  return { order, checkout };
}

/** A school paying one of its due subscription invoices online. */
export async function createInvoiceOrder(actor: SchoolActor, invoiceId: string) {
  await connectDB();
  const invoice = await SubInvoice.findOne({ _id: invoiceId, schoolId: actor.schoolId });
  if (!invoice) throw new SubError("Invoice not found.", 404);
  if (invoice.status !== "due") throw new SubError(invoice.status === "paid" ? "This invoice is already paid." : "This invoice can't be paid.", 409);
  if (!razorpayEnabled()) throw new SubError("Online payment isn't available right now. Please pay by bank transfer and share the reference with EduNivo.", 503);

  // Reuse an open order for the same invoice instead of piling up new ones.
  const open = await SubOrder.findOne({ kind: "invoice", invoiceId: invoice._id, status: "payment_pending", razorpayOrderId: { $ne: null } });
  if (open) {
    return { order: open, checkout: { orderId: open.razorpayOrderId as string, amount: Math.round(open.total * 100), currency: "INR", keyId: process.env.RAZORPAY_KEY_ID as string } };
  }

  const order = await SubOrder.create({
    orderNo: await nextNo("ORD"),
    kind: "invoice",
    invoiceId: invoice._id,
    schoolId: actor.schoolId,
    schoolName: invoice.billTo?.name || actor.schoolName,
    schoolEmail: invoice.billTo?.email || actor.email,
    items: invoice.lines.map((l) => ({ featureKey: "", name: l.description, billingCycle: "", unitPrice: l.amount })),
    subtotal: roundMoney(invoice.subtotal - invoice.discount),
    taxPercent: invoice.taxPercent,
    taxAmount: invoice.taxAmount,
    total: invoice.total,
    status: "pending",
    placedByName: actor.name,
    timeline: [event("pending", actor.name, `Paying invoice ${invoice.invoiceNo}`)],
  });
  const checkout = await openGatewayOrder(order);
  if (!checkout) throw new SubError("Could not start online payment. Please try again.", 502);
  await audit(actor, "order.created", "order", String(order._id), `${order.orderNo} · pay ${invoice.invoiceNo}`, { total: order.total });
  return { order, checkout };
}

/**
 * "Pay now" on an unpaid order the school left (closed the Razorpay window,
 * or the gateway was down when it was placed). Reuses the existing gateway
 * order so the amount and any in-flight payment stay attached to it.
 */
export async function resumeOrderPayment(actor: SchoolActor, orderId: string) {
  await connectDB();
  const order = await SubOrder.findOne({ _id: orderId, schoolId: actor.schoolId });
  if (!order) throw new SubError("Order not found.", 404);
  if (order.status !== "pending" && order.status !== "payment_pending") {
    throw new SubError(`This order can't be paid (it is ${order.status.replace("_", " ")}).`, 409);
  }
  if (!razorpayEnabled()) throw new SubError("Online payment isn't available right now. Our team will share payment details for this order.", 503);

  if (order.kind === "addon") {
    // Don't take money for something the school got another way since ordering.
    const keys = order.items.map((i) => i.featureKey);
    const access = await schoolAccess(actor.schoolId);
    const inPackage = new Set([...(access.subscription?.featureKeys || []), ...(access.subscription?.extraFeatureKeys || [])]);
    const newer = await SubLicense.find({ schoolId: actor.schoolId, featureKey: { $in: keys }, status: "active", createdAt: { $gt: order.createdAt } }).select("featureKey").lean();
    const clash = order.items.find((i) => inPackage.has(i.featureKey) || newer.some((l) => l.featureKey === i.featureKey));
    if (clash) throw new SubError(`${clash.name} is already active for your school. Cancel this order instead.`, 409);
  }

  if (order.status === "payment_pending" && order.razorpayOrderId) {
    return { order, checkout: { orderId: order.razorpayOrderId, amount: Math.round(order.total * 100), currency: "INR", keyId: process.env.RAZORPAY_KEY_ID as string } };
  }
  const checkout = await openGatewayOrder(order);
  if (!checkout) throw new SubError("Could not start online payment. Please try again.", 502);
  return { order, checkout };
}

// ---- Payment ----------------------------------------------------------------

function signatureValid(orderId: string, paymentId: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function recordPayment(order: ISubOrder, p: { method: PaymentMethod; reference: string; gatewayPaymentId: string | null; verifiedBy: ISubPayment["verifiedBy"]; byName: string }) {
  const existing = await SubPayment.findOne({ orderId: order._id });
  if (existing) return existing;
  try {
    return await SubPayment.create({
      txnNo: await nextNo("TXN"),
      schoolId: order.schoolId,
      schoolName: order.schoolName,
      purpose: order.kind === "addon" ? "addon" : "subscription",
      orderId: order._id,
      orderNo: order.orderNo,
      invoiceId: order.invoiceId,
      amount: order.total,
      method: p.method,
      reference: p.reference,
      gatewayOrderId: order.razorpayOrderId || "",
      gatewayPaymentId: p.gatewayPaymentId,
      verifiedBy: p.verifiedBy,
      recordedByName: p.byName,
      paidAt: new Date(),
    });
  } catch (err) {
    // Lost a race with the webhook/callback: the other one recorded it.
    if ((err as { code?: number }).code === 11000) {
      const again = await SubPayment.findOne({ orderId: order._id });
      if (again) return again;
    }
    throw err;
  }
}

/** pending/payment_pending -> paid, exactly once. Returns the order either way. */
async function claimPaid(orderId: Types.ObjectId | string, set: Record<string, unknown>, by: string, note: string) {
  const claimed = await SubOrder.findOneAndUpdate(
    { _id: orderId, status: { $in: ["pending", "payment_pending"] } },
    { $set: { status: "paid", ...set }, $push: { timeline: event("paid", by, note) } },
    { returnDocument: "after" },
  );
  return claimed ?? (await SubOrder.findById(orderId));
}

/** Browser callback after Razorpay Checkout. */
export async function verifyCheckout(actor: SchoolActor, orderId: string, body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }, origin: string) {
  await connectDB();
  const order = await SubOrder.findOne({ _id: orderId, schoolId: actor.schoolId });
  if (!order) throw new SubError("Order not found.", 404);
  if (!order.razorpayOrderId || order.razorpayOrderId !== body.razorpay_order_id) throw new SubError("This payment doesn't belong to this order.", 403);
  if (!signatureValid(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)) {
    await audit(actor, "payment.signature_failed", "order", orderId, `${order.orderNo}: signature check failed`);
    throw new SubError("Payment verification failed. If money was deducted, it will be confirmed automatically or refunded by your bank.", 400);
  }
  if (["cancelled", "refunded"].includes(order.status)) throw new SubError("This order was cancelled. Please contact support about this payment.", 409);
  return settleGatewayPayment(order._id, body.razorpay_payment_id, "signature", actor.name, origin);
}

/** Razorpay webhook (payment.captured / order.paid) for one of our orders. */
export async function settleFromWebhook(razorpayOrderId: string, paymentId: string, amountPaise: number | null, origin: string) {
  await connectDB();
  const order = await SubOrder.findOne({ razorpayOrderId });
  if (!order) return null;
  if (amountPaise != null && amountPaise !== Math.round(order.total * 100)) {
    console.error("[subscriptions] webhook amount mismatch", order.orderNo, amountPaise);
    await notifySubAdmins({ type: "payment_mismatch", title: `Payment amount mismatch on ${order.orderNo}`, body: "Check this order in Razorpay before activating.", link: `/super-admin/subscriptions/orders?open=${order._id}` });
    return null;
  }
  if (["cancelled", "refunded"].includes(order.status)) {
    await notifySubAdmins({ type: "payment_on_cancelled", title: `Payment received for cancelled order ${order.orderNo}`, body: "Refund or reactivate it from Razorpay.", link: `/super-admin/subscriptions/orders?open=${order._id}` });
    return null;
  }
  return settleGatewayPayment(order._id, paymentId, "webhook", "Razorpay", origin);
}

async function settleGatewayPayment(orderId: Types.ObjectId, paymentId: string, via: "signature" | "webhook", by: string, origin: string) {
  const order = await claimPaid(orderId, { razorpayPaymentId: paymentId }, by, via === "webhook" ? "Payment captured (webhook)" : "Payment signature verified");
  if (!order) throw new SubError("Order not found.", 404);
  const recorded = await SubPayment.findOne({ orderId: order._id }).select("gatewayPaymentId").lean();
  const otherPayment = (order.razorpayPaymentId && order.razorpayPaymentId !== paymentId) || (recorded && recorded.gatewayPaymentId !== paymentId);
  if (otherPayment) {
    // A second, different payment for an order that's already paid -- needs a human.
    await notifySubAdmins({ type: "duplicate_payment", title: `Second payment on ${order.orderNo}`, body: `Razorpay payment ${paymentId} arrived for an order that was already paid. Refund it in Razorpay.`, link: `/super-admin/subscriptions/orders?open=${order._id}` });
    return order;
  }
  if (order.status === "activated") return order;
  const payment = await recordPayment(order, { method: "razorpay", reference: paymentId, gatewayPaymentId: paymentId, verifiedBy: via, byName: by });
  if (!order.paymentId) await SubOrder.updateOne({ _id: order._id }, { $set: { paymentId: payment._id } });
  return fulfillOrder(order._id, { name: by, role: "system" }, origin);
}

/** Super Admin records an offline payment for a pending order, then activates it. */
export async function markOrderPaid(orderId: string, admin: Actor, p: { method: PaymentMethod; reference: string }, origin: string) {
  await connectDB();
  const before = await SubOrder.findById(orderId);
  if (!before) throw new SubError("Order not found.", 404);
  if (!["pending", "payment_pending"].includes(before.status)) throw new SubError(`This order is already ${before.status.replace("_", " ")}.`, 409);
  const order = await claimPaid(orderId, {}, admin.name, `${PAYMENT_METHOD_LABELS[p.method]} · ${p.reference}`);
  if (!order || order.status !== "paid") throw new SubError("This order was updated by someone else. Refresh and try again.", 409);
  const payment = await recordPayment(order, { method: p.method, reference: p.reference, gatewayPaymentId: null, verifiedBy: "manual", byName: admin.name });
  await SubOrder.updateOne({ _id: order._id }, { $set: { paymentId: payment._id } });
  await audit(admin, "order.marked_paid", "order", orderId, `${order.orderNo} paid by ${PAYMENT_METHOD_LABELS[p.method]} (${p.reference})`);
  return fulfillOrder(order._id, { name: admin.name, role: "superadmin" }, origin);
}

// ---- Fulfilment -------------------------------------------------------------

async function sellerAndBuyer(schoolId: Types.ObjectId | string) {
  const [settings, admin] = await Promise.all([getSubSettings(), Admin.findById(schoolId).select("schoolName email schoolEmail schoolPhone phone schoolAddress name").lean()]);
  return {
    settings,
    admin,
    billTo: {
      name: admin?.schoolName || "",
      email: admin?.schoolEmail || admin?.email || "",
      phone: admin?.schoolPhone || admin?.phone || "",
      address: admin?.schoolAddress || "",
    },
  };
}

/**
 * paid/verified -> activated. Safe to call any number of times: the invoice,
 * licenses and payment are each unique per order, and only the call that
 * flips the order to "activated" sends notifications.
 */
export async function fulfillOrder(orderId: Types.ObjectId | string, by: { name: string; role: "superadmin" | "schooladmin" | "system" }, origin: string) {
  const order = await SubOrder.findById(orderId);
  if (!order) throw new SubError("Order not found.", 404);
  if (order.status === "activated") return order;
  if (!["paid", "verified"].includes(order.status)) throw new SubError("Only a paid order can be activated.", 409);
  const payment = await SubPayment.findOne({ orderId: order._id });
  if (!payment) throw new SubError("No payment is recorded for this order yet.", 409);

  try {
    if (order.status === "paid") {
      await SubOrder.updateOne({ _id: order._id, status: "paid" }, { $set: { status: "verified" }, $push: { timeline: event("verified", by.name, "Payment verified") } });
    }

    let invoice: ISubInvoice | null;
    const activatedItems: { name: string; until: Date | null }[] = [];

    if (order.kind === "invoice") {
      invoice = await SubInvoice.findOneAndUpdate(
        { _id: order.invoiceId, status: "due" },
        { $set: { status: "paid", paidAt: payment.paidAt, paymentId: payment._id } },
        { returnDocument: "after" },
      );
      invoice = invoice ?? (await SubInvoice.findById(order.invoiceId));
      if (invoice?.subscriptionId) await refreshSubscriptionPaymentStatus(invoice.schoolId);
    } else {
      invoice = await SubInvoice.findOne({ orderId: order._id, kind: "addon" });
      if (!invoice) {
        const { settings, billTo } = await sellerAndBuyer(order.schoolId);
        try {
          invoice = await SubInvoice.create({
            invoiceNo: await nextInvoiceNo(),
            kind: "addon",
            schoolId: order.schoolId,
            billTo,
            seller: settings.seller,
            lines: order.items.map((i) => ({ description: `${i.name} add-on`, detail: CYCLE_LABELS[i.billingCycle] || i.billingCycle, quantity: 1, unitPrice: i.unitPrice, amount: i.unitPrice })),
            subtotal: order.subtotal,
            discount: 0,
            taxPercent: order.taxPercent,
            taxAmount: order.taxAmount,
            total: order.total,
            status: "paid",
            issuedAt: new Date(),
            paidAt: payment.paidAt,
            orderId: order._id,
            paymentId: payment._id,
            notes: settings.invoiceFooter,
            createdByName: by.name,
          });
        } catch (err) {
          if ((err as { code?: number }).code !== 11000) throw err;
          invoice = await SubInvoice.findOne({ orderId: order._id, kind: "addon" });
        }
      }

      for (const item of order.items) {
        const existing = await SubLicense.findOne({ orderId: order._id, featureKey: item.featureKey });
        if (existing) {
          activatedItems.push({ name: item.name, until: existing.endDate });
          continue;
        }
        // Renewing an add-on that's still running: the new term starts when the old one ends.
        const current = await SubLicense.findOne({ schoolId: order.schoolId, featureKey: item.featureKey, status: "active", endDate: { $gte: new Date() } }).sort({ endDate: -1 });
        const start = current?.endDate && current.endDate > new Date() ? new Date(current.endDate) : new Date();
        const end = licenseEnd(start, item.billingCycle);
        try {
          await SubLicense.create({
            licenseNo: await nextNo("LIC"),
            schoolId: order.schoolId,
            schoolName: order.schoolName,
            featureKey: item.featureKey,
            featureName: item.name,
            source: "addon",
            billingCycle: item.billingCycle,
            price: item.unitPrice,
            startDate: start,
            endDate: end,
            status: "active",
            orderId: order._id,
            orderNo: order.orderNo,
            paymentId: payment._id,
            transactionNo: payment.txnNo,
            invoiceId: invoice?._id ?? null,
            invoiceNo: invoice?.invoiceNo ?? "",
            renewedFromId: current?._id ?? null,
            createdByName: by.name,
          });
        } catch (err) {
          if ((err as { code?: number }).code !== 11000) throw err;
        }
        activatedItems.push({ name: item.name, until: end });
      }
    }

    if (invoice && !payment.invoiceId) await SubPayment.updateOne({ _id: payment._id }, { $set: { invoiceId: invoice._id, invoiceNo: invoice.invoiceNo } });

    const done = await SubOrder.findOneAndUpdate(
      { _id: order._id, status: { $in: ["paid", "verified"] } },
      { $set: { status: "activated", activatedAt: new Date(), lastError: "", paymentId: payment._id }, $push: { timeline: event("activated", by.name, order.kind === "invoice" ? "Invoice marked paid" : "Features activated") } },
      { returnDocument: "after" },
    );
    if (!done) return (await SubOrder.findById(order._id)) as ISubOrder; // someone else finished it

    // Only the winner of the final transition notifies.
    const names = order.items.map((i) => i.name);
    if (order.kind === "addon") {
      await history(order.schoolId, "addon_activated", `${names.join(", ")} activated (${order.orderNo})`, by, { orderId: String(order._id), total: order.total });
      await notifySchool(order.schoolId, { type: "addon_activated", title: `${names.length === 1 ? names[0] : `${names.length} add-ons`} activated`, body: `Payment received for ${order.orderNo}. Your new features are live.`, link: "/dashboard/subscription" });
    } else {
      await history(order.schoolId, "invoice_paid", `Invoice ${invoice?.invoiceNo ?? ""} paid online (${order.orderNo})`, by, { orderId: String(order._id), total: order.total });
      await notifySchool(order.schoolId, { type: "invoice_paid", title: `Invoice ${invoice?.invoiceNo ?? ""} paid`, body: "Thank you, your payment was received.", link: "/dashboard/subscription?tab=invoices" });
    }
    await notifySubAdmins({ type: "order_activated", title: `${order.schoolName} paid ${order.orderNo}`, body: `${names.join(", ")} · ₹${order.total.toLocaleString("en-IN")}`, link: `/super-admin/subscriptions/orders?open=${order._id}`, schoolId: order.schoolId });
    await audit({ id: "", name: by.name, role: by.role }, "order.activated", "order", String(order._id), `${order.orderNo} activated`, { total: order.total });

    const admin = await Admin.findById(order.schoolId).select("name email").lean();
    if (order.kind === "addon" && admin?.email) {
      await sendAddonActivatedEmail(admin.email, { name: admin.name || "there", schoolName: order.schoolName, orderNo: order.orderNo, invoiceNo: invoice?.invoiceNo ?? "", total: order.total, items: activatedItems, url: `${origin}/dashboard/subscription` });
    }
    await sendAdminOrderEmail({ schoolName: order.schoolName, orderNo: order.orderNo, total: order.total, items: names, status: "activated", url: `${origin}/super-admin/subscriptions/orders?open=${order._id}` });
    return done;
  } catch (err) {
    console.error("[subscriptions] fulfilment failed", order.orderNo, err);
    await SubOrder.updateOne({ _id: order._id }, { $set: { lastError: "Activation failed. Use Activate to retry." } });
    await notifySubAdmins({ type: "activation_failed", title: `Activation failed for ${order.orderNo}`, body: "The payment is recorded. Open the order and press Activate to retry.", link: `/super-admin/subscriptions/orders?open=${order._id}` });
    throw new SubError("Payment received, but activation didn't finish. Our team has been alerted and will activate it shortly.", 500);
  }
}

/** Keeps subscription.paymentStatus in step with its invoices. */
export async function refreshSubscriptionPaymentStatus(schoolId: Types.ObjectId | string) {
  const sub = await SubSchoolSubscription.findOne({ schoolId });
  if (!sub) return;
  const due = await SubInvoice.find({ schoolId, status: "due", kind: { $in: ["subscription", "renewal"] } }).select("dueDate").lean();
  const next = due.length === 0 ? "paid" : due.some((d) => d.dueDate && new Date(d.dueDate).getTime() < Date.now()) ? "overdue" : "pending";
  if (sub.paymentStatus !== next) {
    sub.paymentStatus = next;
    await sub.save();
  }
}

// ---- Cancel / refund -------------------------------------------------------

export async function cancelOrder(orderId: string, by: Actor, reason: string, opts: { schoolId?: string } = {}) {
  await connectDB();
  const filter: Record<string, unknown> = { _id: orderId, status: { $in: ["pending", "payment_pending"] } };
  if (opts.schoolId) filter.schoolId = opts.schoolId;
  const order = await SubOrder.findOneAndUpdate(
    filter,
    { $set: { status: "cancelled", cancelReason: reason }, $push: { timeline: event("cancelled", by.name, reason) } },
    { returnDocument: "after" },
  );
  if (!order) {
    const exists = await SubOrder.findOne(opts.schoolId ? { _id: orderId, schoolId: opts.schoolId } : { _id: orderId }).select("status").lean();
    if (!exists) throw new SubError("Order not found.", 404);
    throw new SubError(`Only an unpaid order can be cancelled (this one is ${exists.status.replace("_", " ")}).`, 409);
  }
  await audit(by, "order.cancelled", "order", orderId, `${order.orderNo} cancelled: ${reason}`);
  return order;
}

export async function refundOrder(orderId: string, admin: Actor, reason: string) {
  await connectDB();
  const order = await SubOrder.findOneAndUpdate(
    { _id: orderId, status: { $in: ["paid", "verified", "activated"] } },
    { $set: { status: "refunded", cancelReason: reason }, $push: { timeline: event("refunded", admin.name, reason) } },
    { returnDocument: "after" },
  );
  if (!order) throw new SubError("Only a paid order can be refunded.", 409);
  await Promise.all([
    SubLicense.updateMany({ orderId: order._id, status: { $in: ["active", "expired"] } }, { $set: { status: "refunded", note: `Refunded: ${reason}` } }),
    SubPayment.updateOne({ orderId: order._id }, { $set: { status: "refunded", refundedAt: new Date() } }),
    order.kind === "addon"
      ? SubInvoice.updateOne({ orderId: order._id, kind: "addon" }, { $set: { status: "void", notes: `Refunded: ${reason}` } })
      : SubInvoice.updateOne({ _id: order.invoiceId }, { $set: { status: "due", paidAt: null, paymentId: null } }),
  ]);
  if (order.kind === "invoice") await refreshSubscriptionPaymentStatus(order.schoolId);
  await history(order.schoolId, "order_refunded", `${order.orderNo} refunded: ${reason}`, { name: admin.name, role: "superadmin" });
  await notifySchool(order.schoolId, { type: "order_refunded", title: `Order ${order.orderNo} refunded`, body: reason, link: "/dashboard/subscription?tab=orders" });
  await audit(admin, "order.refunded", "order", orderId, `${order.orderNo} refunded: ${reason}`, { total: order.total });
  return order;
}

