import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { audit, history } from "@/lib/subscriptions/core";
import { escapeRegex, fail, handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { schoolPricingSchema } from "@/lib/subscriptions/validation";
import { getTenant } from "@/lib/subscriptions/schools";
import { Admin } from "@/models/Admin";
import { SubSchoolPricing } from "@/models/subscriptions/SubSchoolPricing";
import { SubFeaturePricing } from "@/models/subscriptions/SubFeaturePricing";
import { SubPackage } from "@/models/subscriptions/SubPackage";
import { SubFeature } from "@/models/subscriptions/SubFeature";

// GET  ?type=package|feature&q=&page= -- negotiated prices per school.
// POST {type, schoolId, packageId|featureKey, monthlyPrice, yearlyPrice, ...} -- create or update one.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const type = sp.get("type") === "feature" ? "feature" : "package";
    const { page, limit, skip } = pageParams(sp, 20);
    const q = (sp.get("q") || "").trim();
    const filter: Record<string, unknown> = {};
    if (q) {
      const ids = await Admin.find({ $or: [{ schoolName: { $regex: escapeRegex(q), $options: "i" } }, { schoolCode: { $regex: escapeRegex(q), $options: "i" } }] }).distinct("_id");
      filter.schoolId = { $in: ids };
    }
    const Model = type === "feature" ? SubFeaturePricing : SubSchoolPricing;
    const [total, rows] = await Promise.all([
      (Model as typeof SubSchoolPricing).countDocuments(filter),
      (Model as typeof SubSchoolPricing).find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    ]);
    const schools = await Admin.find({ _id: { $in: rows.map((r) => r.schoolId) } }).select("schoolName schoolCode").lean();
    const schoolBy = new Map(schools.map((s) => [String(s._id), s]));
    let data: Record<string, unknown>[];
    if (type === "package") {
      const pkgs = await SubPackage.find({ _id: { $in: rows.map((r) => (r as { packageId: Types.ObjectId }).packageId) } }).select("name monthlyPrice yearlyPrice color").lean();
      const pkgBy = new Map(pkgs.map((p) => [String(p._id), p]));
      data = rows.map((r) => ({ ...r, school: schoolBy.get(String(r.schoolId)) || null, package: pkgBy.get(String((r as { packageId: Types.ObjectId }).packageId)) || null }));
    } else {
      const keys = rows.map((r) => (r as unknown as { featureKey: string }).featureKey);
      const feats = await SubFeature.find({ key: { $in: keys } }).select("key name icon monthlyPrice yearlyPrice defaultPrice").lean();
      const fBy = new Map(feats.map((f) => [f.key, f]));
      data = rows.map((r) => ({ ...r, school: schoolBy.get(String(r.schoolId)) || null, feature: fBy.get((r as unknown as { featureKey: string }).featureKey) || null }));
    }
    return ok({ data, pagination: pageMeta(total, page, limit), totals: { package: await SubSchoolPricing.estimatedDocumentCount(), feature: await SubFeaturePricing.estimatedDocumentCount() } });
  } catch (err) {
    return handleError(err, "Failed to load school pricing.");
  }
}

export async function POST(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const input = schoolPricingSchema.parse(await req.json());
    const { admin } = await getTenant(input.schoolId);
    if (input.validUntil && input.validUntil.getTime() < Date.now()) return fail("“Valid until” is in the past.", 400);
    let summary: string;
    let doc;
    if (input.type === "package") {
      const pkg = await SubPackage.findById(input.packageId).select("name").lean();
      if (!pkg) return fail("Package not found.", 404);
      doc = await SubSchoolPricing.findOneAndUpdate(
        { schoolId: input.schoolId, packageId: input.packageId },
        { $set: { monthlyPrice: input.monthlyPrice, yearlyPrice: input.yearlyPrice, validUntil: input.validUntil, notes: input.notes, updatedByName: gate.actor.name } },
        { upsert: true, returnDocument: "after" },
      );
      summary = `${pkg.name} price for ${admin.schoolName}: ₹${input.monthlyPrice.toLocaleString("en-IN")}/mo, ₹${input.yearlyPrice.toLocaleString("en-IN")}/yr`;
    } else {
      const f = await SubFeature.findOne({ key: input.featureKey }).select("name").lean();
      if (!f) return fail("Feature not found.", 404);
      doc = await SubFeaturePricing.findOneAndUpdate(
        { schoolId: input.schoolId, featureKey: input.featureKey },
        { $set: { monthlyPrice: input.monthlyPrice, yearlyPrice: input.yearlyPrice, defaultPrice: input.defaultPrice, validUntil: input.validUntil, notes: input.notes, updatedByName: gate.actor.name } },
        { upsert: true, returnDocument: "after" },
      );
      summary = `${f.name} add-on price for ${admin.schoolName}: ₹${input.monthlyPrice.toLocaleString("en-IN")}/mo, ₹${input.yearlyPrice.toLocaleString("en-IN")}/yr`;
    }
    await history(input.schoolId, "pricing_set", summary, { name: gate.actor.name, role: "superadmin" });
    await audit(gate.actor, "pricing.saved", `${input.type}_pricing`, String(doc._id), summary);
    return ok({ data: doc, message: "Negotiated price saved." });
  } catch (err) {
    return handleError(err, "Failed to save the price.");
  }
}
