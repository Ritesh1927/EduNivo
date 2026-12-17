import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { sweepExpiredLicenses } from "@/lib/subscriptions/core";
import { escapeRegex, handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { LICENSE_STATUSES } from "@/lib/subscriptions/options";
import { SubLicense } from "@/models/subscriptions/SubLicense";

// GET ?status=&feature=&q=&page= -- every add-on license.
// status "expiring" = active and ending within 30 days.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    await sweepExpiredLicenses(true);
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp, 20);
    const filter: Record<string, unknown> = {};
    const status = sp.get("status");
    if (status === "expiring") Object.assign(filter, { status: "active", endDate: { $ne: null, $lte: new Date(Date.now() + 30 * 86_400_000) } });
    else if (status && (LICENSE_STATUSES as readonly string[]).includes(status)) filter.status = status;
    const feature = sp.get("feature");
    if (feature) filter.featureKey = feature;
    const q = (sp.get("q") || "").trim();
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: "i" };
      filter.$or = [{ licenseNo: rx }, { schoolName: rx }, { featureName: rx }, { orderNo: rx }, { transactionNo: rx }, { invoiceNo: rx }];
    }
    const [total, rows, counts] = await Promise.all([
      SubLicense.countDocuments(filter),
      SubLicense.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      SubLicense.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    ]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
  } catch (err) {
    return handleError(err, "Failed to load licenses.");
  }
}
