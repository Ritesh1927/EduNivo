import { connectDB } from "@/lib/db";
import { PartnerCounter, PartnerSettings, type IPartnerSettings } from "@/models/partners/PartnerSettings";

// Partner Program settings: one document, created with defaults on first
// read and cached briefly per server instance (it is read on every click).

export type PartnerSettingsData = Omit<IPartnerSettings, keyof import("mongoose").Document | "key" | "lastHousekeepingAt">;

let cached: { value: PartnerSettingsData; at: number } | null = null;
const TTL_MS = 30_000;

export async function getPartnerSettings(): Promise<PartnerSettingsData> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  await connectDB();
  const doc = await PartnerSettings.findOneAndUpdate({ key: "global" }, { $setOnInsert: { key: "global" } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }).lean();
  const value: PartnerSettingsData = {
    applicationsOpen: doc.applicationsOpen,
    referralWindowDays: doc.referralWindowDays,
    minWithdrawal: doc.minWithdrawal,
    autoApproveCommissions: doc.autoApproveCommissions,
    campaignEndingAlertDays: doc.campaignEndingAlertDays,
    defaultCommissionType: doc.defaultCommissionType,
    defaultCommissionValue: doc.defaultCommissionValue,
    defaultCommissionPlan: doc.defaultCommissionPlan,
    defaultDiscountType: doc.defaultDiscountType,
    defaultDiscountValue: doc.defaultDiscountValue,
  };
  cached = { value, at: Date.now() };
  return value;
}

export async function updatePartnerSettings(patch: Partial<PartnerSettingsData>): Promise<PartnerSettingsData> {
  await connectDB();
  await PartnerSettings.findOneAndUpdate({ key: "global" }, { $set: patch, $setOnInsert: { key: "global" } }, { upsert: true, runValidators: true });
  cached = null;
  return getPartnerSettings();
}

/** Next human-friendly number, e.g. nextNumber("APP") -> "APP-2026-0007". */
export async function nextNumber(prefix: string): Promise<string> {
  await connectDB();
  const year = new Date().getFullYear();
  const counter = await PartnerCounter.findOneAndUpdate({ _id: `${prefix}-${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  return `${prefix}-${year}-${String(counter.seq).padStart(4, "0")}`;
}
