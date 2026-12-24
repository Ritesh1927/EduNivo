import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Admin } from "@/models/Admin";
import { School } from "@/models/School";
import { SubPackage, type ISubPackage } from "@/models/subscriptions/SubPackage";
import { SubFeature } from "@/models/subscriptions/SubFeature";
import { SubSchoolPricing } from "@/models/subscriptions/SubSchoolPricing";
import { SubSchoolSubscription, type ISubSchoolSubscription } from "@/models/subscriptions/SubSchoolSubscription";
import { SubInvoice } from "@/models/subscriptions/SubInvoice";
import { SubPayment } from "@/models/subscriptions/SubPayment";
import { SubLicense } from "@/models/subscriptions/SubLicense";
import { SubError } from "./http";
import type { Actor } from "./auth";
import { audit, getSubSettings, history, nextInvoiceNo, nextNo, notifySchool } from "./core";
import { refreshSubscriptionPaymentStatus } from "./orders";
import { sendSubscriptionChangedEmail } from "./emails";
import { addMonths, CYCLE_LABELS, CYCLE_MONTHS, PAYMENT_METHOD_LABELS, roundMoney, type PaymentMethod, type SubscriptionCycle } from "./options";

// School-side operations a Super Admin performs: assign / change / renew a
// package at a negotiated price, invoices, offline payments and licenses.

/**
 * School ids in this module are the school admin's Admin._id. The Super
 * Admin's school list and the registration API use School._id instead, so
 * accept either and return the Admin id. Unknown ids pass through unchanged
 * (getTenant then reports "School not found.").
 */
export async function resolveSchoolId(id: string): Promise<string> {
  if (!Types.ObjectId.isValid(id)) return id;
  await connectDB();
  if (await Admin.exists({ _id: id })) return id;
  const school = await School.findById(id).select("adminUserId").lean();
  return school?.adminUserId ? String(school.adminUserId) : id;
}

export async function getTenant(schoolId: string) {
  if (!Types.ObjectId.isValid(schoolId)) throw new SubError("School not found.", 404);
  await connectDB();
  const admin = await Admin.findById(schoolId).select("schoolName schoolCode email schoolEmail schoolPhone phone schoolAddress name isActive createdAt").lean();
  if (!admin) throw new SubError("School not found.", 404);
  const school = await School.findOne({ adminUserId: schoolId }).select("code name license.planName license.status").lean();
  return { admin, school };
}

export function cycleMonths(cycle: SubscriptionCycle, months?: number): number {
  return cycle === "custom" ? Math.max(1, months || 1) : CYCLE_MONTHS[cycle];
}

/** The list price of a package for a term: yearly price for 12 months, monthly price x months otherwise. */
export function packageTermPrice(p: { monthlyPrice: number; yearlyPrice: number }, months: number): number {
  if (months === 12 && p.yearlyPrice > 0) return roundMoney(p.yearlyPrice);
  if (months % 12 === 0 && p.yearlyPrice > 0) return roundMoney((p.yearlyPrice * months) / 12);
  return roundMoney(p.monthlyPrice * months);
}

/** List and negotiated price of a package for one school, for a term. */
export async function quoteFor(schoolId: string, pkg: Pick<ISubPackage, "_id" | "monthlyPrice" | "yearlyPrice">, months: number) {
  const custom = await SubSchoolPricing.findOne({ schoolId, packageId: pkg._id }).lean();
  const valid = custom && (!custom.validUntil || new Date(custom.validUntil).getTime() >= Date.now());
  const list = packageTermPrice(pkg, months);
  return { list, negotiated: valid ? packageTermPrice(custom, months) : list, customPricing: valid ? custom : null };
}

function discountOf(original: number, negotiated: number) {
  const amount = roundMoney(Math.max(0, original - negotiated));
  return { discountAmount: amount, discountPercent: original > 0 ? Math.round((amount / original) * 1000) / 10 : 0 };
}

async function issueInvoice(opts: {
  sub: ISubSchoolSubscription;
  kind: "subscription" | "renewal";
  periodStart: Date;
  periodEnd: Date;
  months: number;
  paid: boolean;
  method: PaymentMethod;
  reference: string;
  admin: Actor;
}) {
  const { sub } = opts;
  const settings = await getSubSettings();
  const { admin } = await getTenant(String(sub.schoolId));
  const net = roundMoney(sub.negotiatedPrice);
  const tax = roundMoney((net * settings.taxPercent) / 100);
  const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const invoice = await SubInvoice.create({
    invoiceNo: await nextInvoiceNo(),
    kind: opts.kind,
    schoolId: sub.schoolId,
    billTo: { name: admin.schoolName || sub.schoolName, email: admin.schoolEmail || admin.email || "", phone: admin.schoolPhone || admin.phone || "", address: admin.schoolAddress || "" },
    seller: settings.seller,
    lines: [
      {
        description: `${sub.packageName} plan${opts.kind === "renewal" ? " renewal" : ""}`,
        detail: `${CYCLE_LABELS[sub.billingCycle] || `${opts.months} months`} · ${fmt(opts.periodStart)} to ${fmt(opts.periodEnd)}`,
        quantity: 1,
        unitPrice: sub.originalPrice,
        amount: sub.originalPrice,
      },
    ],
    subtotal: sub.originalPrice,
    discount: roundMoney(Math.max(0, sub.originalPrice - net)),
    taxPercent: settings.taxPercent,
    taxAmount: tax,
    total: roundMoney(net + tax),
    status: opts.paid ? "paid" : "due",
    issuedAt: new Date(),
    dueDate: opts.paid ? null : new Date(Date.now() + settings.paymentTermsDays * 86_400_000),
    paidAt: opts.paid ? new Date() : null,
    periodStart: opts.periodStart,
    periodEnd: opts.periodEnd,
    subscriptionId: sub._id,
    notes: settings.invoiceFooter,
    createdByName: opts.admin.name,
  });
  if (opts.paid) {
    const payment = await SubPayment.create({
      txnNo: await nextNo("TXN"),
      schoolId: sub.schoolId,
      schoolName: sub.schoolName,
      purpose: opts.kind === "renewal" ? "renewal" : "subscription",
      invoiceId: invoice._id,
      invoiceNo: invoice.invoiceNo,
      amount: invoice.total,
      method: opts.method,
      reference: opts.reference,
      verifiedBy: "manual",
      recordedByName: opts.admin.name,
      paidAt: new Date(),
    });
    invoice.paymentId = payment._id as Types.ObjectId;
    await invoice.save();
  }
  return invoice;
}

export interface AssignInput {
  packageId: string;
  billingCycle: SubscriptionCycle;
  months?: number;
  negotiatedPrice: number;
  startDate: string;
  status: "trial" | "active";
  paymentStatus: "paid" | "pending";
  paymentMethod: PaymentMethod;
  paymentReference: string;
  createInvoice: boolean;
  autoRenew: boolean;
  notes: string;
}

export async function assignSubscription(schoolId: string, input: AssignInput, admin: Actor, origin: string) {
  const { admin: tenant } = await getTenant(schoolId);
  const pkg = await SubPackage.findById(input.packageId);
  if (!pkg) throw new SubError("Package not found.", 404);
  if (pkg.status === "archived") throw new SubError("That package is disabled. Enable it first.", 409);

  const months = cycleMonths(input.billingCycle, input.months);
  const start = new Date(input.startDate);
  const renewal = addMonths(start, months);
  const { list } = await quoteFor(schoolId, pkg, months);
  const negotiated = roundMoney(input.negotiatedPrice);
  const existing = await SubSchoolSubscription.findOne({ schoolId });
  const isChange = !!existing;
  const before = existing ? { packageName: existing.packageName, negotiatedPrice: existing.negotiatedPrice, billingCycle: existing.billingCycle } : null;
  const direction = existing ? await changeDirection(existing.packageId ? String(existing.packageId) : null, pkg) : null;

  const doc = existing ?? new SubSchoolSubscription({ schoolId });
  Object.assign(doc, {
    schoolName: tenant.schoolName || "",
    schoolEmail: tenant.email || "",
    packageId: pkg._id,
    packageName: pkg.name,
    billingCycle: input.billingCycle,
    months,
    originalPrice: list,
    negotiatedPrice: negotiated,
    ...discountOf(list, negotiated),
    startDate: start,
    renewalDate: renewal,
    status: input.status,
    paymentStatus: input.paymentStatus,
    featureKeys: [...pkg.featureKeys],
    autoRenew: input.autoRenew,
    notes: input.notes,
    assignedByName: admin.name,
  });
  if (!existing) doc.extraFeatureKeys = [];
  await doc.save();

  let invoiceNo: string | undefined;
  if (input.createInvoice && negotiated > 0) {
    const inv = await issueInvoice({ sub: doc, kind: "subscription", periodStart: start, periodEnd: renewal, months, paid: input.paymentStatus === "paid", method: input.paymentMethod, reference: input.paymentReference, admin });
    invoiceNo = inv.invoiceNo;
  }

  const verb = direction === "upgraded" ? "Upgraded" : direction === "downgraded" ? "Downgraded" : "Plan changed";
  const summary = isChange
    ? `${verb} from ${before?.packageName} to ${pkg.name} at ₹${negotiated.toLocaleString("en-IN")} (${CYCLE_LABELS[input.billingCycle]})`
    : `${pkg.name} assigned at ₹${negotiated.toLocaleString("en-IN")} (${CYCLE_LABELS[input.billingCycle]})`;
  await history(schoolId, direction ?? "assigned", summary, { name: admin.name, role: "superadmin" }, { before, after: { packageName: pkg.name, negotiatedPrice: negotiated, billingCycle: input.billingCycle }, invoiceNo });
  await audit(admin, isChange ? "subscription.changed" : "subscription.assigned", "subscription", String(doc._id), `${tenant.schoolName}: ${summary}`);
  await notifySchool(schoolId, { type: "plan_changed", title: `You're on the ${pkg.name} plan`, body: `Renews on ${renewal.toLocaleDateString("en-IN")}.`, link: "/dashboard/subscription" });
  if (tenant.email) {
    await sendSubscriptionChangedEmail(tenant.email, { name: tenant.name || "there", schoolName: tenant.schoolName || "", packageName: pkg.name, price: negotiated, cycle: CYCLE_LABELS[input.billingCycle], renewalDate: renewal, paymentStatus: input.paymentStatus, invoiceNo, url: `${origin}/dashboard/subscription` });
  }
  return doc;
}

/**
 * Upgrade or downgrade, judged by the packages' list prices (yearly, then
 * monthly) and then by display order. Same package or a tie = "package_changed".
 */
async function changeDirection(fromId: string | null, to: Pick<ISubPackage, "_id" | "monthlyPrice" | "yearlyPrice" | "sortOrder">) {
  if (!fromId || fromId === String(to._id)) return "package_changed" as const;
  const from = await SubPackage.findById(fromId).select("monthlyPrice yearlyPrice sortOrder").lean();
  if (!from) return "package_changed" as const;
  const diff = (to.yearlyPrice || to.monthlyPrice * 12) - (from.yearlyPrice || from.monthlyPrice * 12) || (to.sortOrder ?? 0) - (from.sortOrder ?? 0);
  return diff > 0 ? ("upgraded" as const) : diff < 0 ? ("downgraded" as const) : ("package_changed" as const);
}

export async function renewSubscription(
  schoolId: string,
  input: { price?: number; paymentStatus: "paid" | "pending"; paymentMethod: PaymentMethod; paymentReference: string; createInvoice: boolean },
  admin: Actor,
  origin: string,
) {
  await connectDB();
  const sub = await SubSchoolSubscription.findOne({ schoolId });
  if (!sub) throw new SubError("This school has no subscription to renew.", 404);
  if (sub.status === "cancelled") throw new SubError("A cancelled subscription can't be renewed. Assign a package instead.", 409);
  const from = sub.renewalDate.getTime() > Date.now() ? new Date(sub.renewalDate) : new Date();
  const until = addMonths(from, sub.months);
  if (input.price != null) {
    sub.negotiatedPrice = roundMoney(input.price);
    Object.assign(sub, discountOf(sub.originalPrice, sub.negotiatedPrice));
  }
  sub.renewalDate = until;
  sub.status = "active";
  sub.paymentStatus = input.paymentStatus;
  await sub.save();
  let invoiceNo: string | undefined;
  if (input.createInvoice && sub.negotiatedPrice > 0) {
    invoiceNo = (await issueInvoice({ sub, kind: "renewal", periodStart: from, periodEnd: until, months: sub.months, paid: input.paymentStatus === "paid", method: input.paymentMethod, reference: input.paymentReference, admin })).invoiceNo;
  }
  await history(schoolId, "renewed", `Renewed until ${until.toLocaleDateString("en-IN")} at ₹${sub.negotiatedPrice.toLocaleString("en-IN")}`, { name: admin.name, role: "superadmin" }, { invoiceNo });
  await audit(admin, "subscription.renewed", "subscription", String(sub._id), `${sub.schoolName} renewed until ${until.toISOString().slice(0, 10)}`);
  await notifySchool(schoolId, { type: "renewed", title: "Your plan was renewed", body: `${sub.packageName} now runs until ${until.toLocaleDateString("en-IN")}.`, link: "/dashboard/subscription" });
  if (sub.schoolEmail) {
    const { admin: tenant } = await getTenant(schoolId);
    await sendSubscriptionChangedEmail(sub.schoolEmail, { name: tenant.name || "there", schoolName: sub.schoolName, packageName: sub.packageName, price: sub.negotiatedPrice, cycle: CYCLE_LABELS[sub.billingCycle] || `${sub.months} months`, renewalDate: until, paymentStatus: input.paymentStatus, invoiceNo, url: `${origin}/dashboard/subscription`, renewed: true });
  }
  return sub;
}

export async function updateSubscription(schoolId: string, patch: { status?: ISubSchoolSubscription["status"]; note?: string; paymentStatus?: ISubSchoolSubscription["paymentStatus"]; extraFeatureKeys?: string[]; renewalDate?: string; autoRenew?: boolean; notes?: string }, admin: Actor) {
  await connectDB();
  const sub = await SubSchoolSubscription.findOne({ schoolId });
  if (!sub) throw new SubError("This school has no subscription yet.", 404);
  const changes: string[] = [];
  if (patch.status && patch.status !== sub.status) {
    changes.push(`status ${sub.status} → ${patch.status}${patch.note ? ` (${patch.note})` : ""}`);
    sub.status = patch.status;
    await notifySchool(schoolId, { type: "status", title: `Subscription ${patch.status}`, body: patch.note || "", link: "/dashboard/subscription" });
  }
  if (patch.paymentStatus && patch.paymentStatus !== sub.paymentStatus) {
    changes.push(`payment ${sub.paymentStatus} → ${patch.paymentStatus}`);
    sub.paymentStatus = patch.paymentStatus;
  }
  if (patch.extraFeatureKeys) {
    const valid = await SubFeature.find({ key: { $in: patch.extraFeatureKeys } }).select("key name").lean();
    const keys = valid.map((v) => v.key).filter((k) => !sub.featureKeys.includes(k));
    const added = keys.filter((k) => !sub.extraFeatureKeys.includes(k));
    const removed = sub.extraFeatureKeys.filter((k) => !keys.includes(k));
    if (added.length || removed.length) {
      const name = (k: string) => valid.find((v) => v.key === k)?.name || k;
      changes.push([added.length ? `added ${added.map(name).join(", ")}` : "", removed.length ? `removed ${removed.join(", ")}` : ""].filter(Boolean).join("; "));
      sub.extraFeatureKeys = keys;
    }
  }
  if (patch.renewalDate) {
    const d = new Date(patch.renewalDate);
    if (Number.isNaN(d.getTime())) throw new SubError("Enter a valid renewal date.");
    if (d.getTime() !== sub.renewalDate.getTime()) {
      changes.push(`renewal date → ${d.toLocaleDateString("en-IN")}`);
      sub.renewalDate = d;
    }
  }
  if (patch.autoRenew !== undefined && patch.autoRenew !== sub.autoRenew) {
    changes.push(`auto-renew ${patch.autoRenew ? "on" : "off"}`);
    sub.autoRenew = patch.autoRenew;
  }
  if (patch.notes !== undefined && patch.notes !== sub.notes) {
    changes.push("notes updated");
    sub.notes = patch.notes;
  }
  if (!changes.length) return sub;
  await sub.save();
  await history(schoolId, "updated", changes.join("; "), { name: admin.name, role: "superadmin" });
  await audit(admin, "subscription.updated", "subscription", String(sub._id), `${sub.schoolName}: ${changes.join("; ")}`);
  return sub;
}

// ---- Invoices ---------------------------------------------------------------

export async function markInvoicePaid(invoiceId: string, p: { method: PaymentMethod; reference: string }, admin: Actor) {
  await connectDB();
  const invoice = await SubInvoice.findOneAndUpdate({ _id: invoiceId, status: "due" }, { $set: { status: "paid", paidAt: new Date() } }, { returnDocument: "after" });
  if (!invoice) throw new SubError("Only a due invoice can be marked paid.", 409);
  const payment = await SubPayment.create({
    txnNo: await nextNo("TXN"),
    schoolId: invoice.schoolId,
    schoolName: invoice.billTo?.name || "",
    purpose: invoice.kind === "renewal" ? "renewal" : invoice.kind === "addon" ? "addon" : "subscription",
    invoiceId: invoice._id,
    invoiceNo: invoice.invoiceNo,
    amount: invoice.total,
    method: p.method,
    reference: p.reference,
    verifiedBy: "manual",
    recordedByName: admin.name,
    paidAt: new Date(),
  });
  invoice.paymentId = payment._id as Types.ObjectId;
  await invoice.save();
  await refreshSubscriptionPaymentStatus(invoice.schoolId);
  await history(invoice.schoolId, "invoice_paid", `Invoice ${invoice.invoiceNo} paid by ${PAYMENT_METHOD_LABELS[p.method]} (${p.reference})`, { name: admin.name, role: "superadmin" });
  await audit(admin, "invoice.marked_paid", "invoice", invoiceId, `${invoice.invoiceNo} paid (${p.reference})`, { total: invoice.total });
  await notifySchool(invoice.schoolId, { type: "invoice_paid", title: `Invoice ${invoice.invoiceNo} paid`, body: "Thank you, your payment was recorded.", link: "/dashboard/subscription?tab=invoices" });
  return invoice;
}

export async function voidInvoice(invoiceId: string, reason: string, admin: Actor) {
  await connectDB();
  const invoice = await SubInvoice.findOneAndUpdate({ _id: invoiceId, status: "due" }, { $set: { status: "void", notes: `Void: ${reason}` } }, { returnDocument: "after" });
  if (!invoice) throw new SubError("Only a due invoice can be voided.", 409);
  await refreshSubscriptionPaymentStatus(invoice.schoolId);
  await history(invoice.schoolId, "invoice_void", `Invoice ${invoice.invoiceNo} voided: ${reason}`, { name: admin.name, role: "superadmin" });
  await audit(admin, "invoice.voided", "invoice", invoiceId, `${invoice.invoiceNo} voided: ${reason}`);
  return invoice;
}

// ---- Licenses ---------------------------------------------------------------

export async function grantLicense(schoolId: string, input: { featureKey: string; endDate: Date | null; note: string }, admin: Actor) {
  const { admin: tenant } = await getTenant(schoolId);
  const feature = await SubFeature.findOne({ key: input.featureKey }).lean();
  if (!feature) throw new SubError("Feature not found.", 404);
  if (input.endDate && input.endDate.getTime() < Date.now()) throw new SubError("The end date is in the past.");
  const lic = await SubLicense.create({
    licenseNo: await nextNo("LIC"),
    schoolId,
    schoolName: tenant.schoolName || "",
    featureKey: feature.key,
    featureName: feature.name,
    source: "manual",
    billingCycle: input.endDate ? "custom" : "lifetime",
    price: 0,
    startDate: new Date(),
    endDate: input.endDate,
    status: "active",
    note: input.note,
    createdByName: admin.name,
  });
  await history(schoolId, "license_granted", `${feature.name} granted${input.endDate ? ` until ${input.endDate.toLocaleDateString("en-IN")}` : " (no end date)"}`, { name: admin.name, role: "superadmin" });
  await audit(admin, "license.granted", "license", String(lic._id), `${tenant.schoolName}: ${feature.name}`);
  await notifySchool(schoolId, { type: "license_granted", title: `${feature.name} is now active`, body: input.note || "Enabled by the EduNivo team.", link: "/dashboard/subscription" });
  return lic;
}

export async function licenseAction(id: string, action: { action: "revoke"; reason: string } | { action: "extend"; endDate: string | null } | { action: "reactivate" }, admin: Actor) {
  await connectDB();
  const lic = await SubLicense.findById(id);
  if (!lic) throw new SubError("License not found.", 404);
  let summary = "";
  if (action.action === "revoke") {
    if (lic.status !== "active") throw new SubError("Only an active license can be revoked.", 409);
    lic.status = "revoked";
    lic.note = action.reason;
    summary = `${lic.featureName} revoked: ${action.reason}`;
    await notifySchool(lic.schoolId, { type: "license_revoked", title: `${lic.featureName} was switched off`, body: action.reason, link: "/dashboard/subscription" });
  } else if (action.action === "extend") {
    const end = action.endDate ? new Date(action.endDate) : null;
    if (end && (Number.isNaN(end.getTime()) || end.getTime() < Date.now())) throw new SubError("Choose a future end date.");
    lic.endDate = end;
    if (lic.status === "expired") lic.status = "active";
    summary = `${lic.featureName} extended ${end ? `to ${end.toLocaleDateString("en-IN")}` : "with no end date"}`;
  } else {
    if (lic.status === "active") throw new SubError("This license is already active.", 409);
    if (lic.status === "refunded") throw new SubError("A refunded license can't be reactivated. Grant a new one instead.", 409);
    if (lic.endDate && lic.endDate.getTime() < Date.now()) throw new SubError("This license has ended. Extend it instead.", 409);
    lic.status = "active";
    summary = `${lic.featureName} reactivated`;
  }
  await lic.save();
  await history(lic.schoolId, `license_${action.action}`, summary, { name: admin.name, role: "superadmin" });
  await audit(admin, `license.${action.action}`, "license", id, `${lic.schoolName}: ${summary}`);
  return lic;
}

export type { ISubPackage };
