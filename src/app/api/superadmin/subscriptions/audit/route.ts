import { connectDB } from "@/lib/db";
import { requireSubAdmin } from "@/lib/subscriptions/auth";
import { escapeRegex, handleError, ok, pageMeta, pageParams } from "@/lib/subscriptions/http";
import { SubAuditLog } from "@/models/subscriptions/SubAuditLog";

// GET ?entity=&q=&page= -- the module's audit log, newest first.
export async function GET(req: Request) {
  const gate = await requireSubAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const { page, limit, skip } = pageParams(sp, 25);
    const filter: Record<string, unknown> = {};
    const entity = sp.get("entity");
    if (entity && entity !== "all") filter.entity = entity === "pricing" ? { $in: ["package_pricing", "feature_pricing"] } : entity;
    const q = (sp.get("q") || "").trim();
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: "i" };
      filter.$or = [{ summary: rx }, { actorName: rx }, { action: rx }];
    }
    const [total, rows] = await Promise.all([SubAuditLog.countDocuments(filter), SubAuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean()]);
    return ok({ data: rows, pagination: pageMeta(total, page, limit) });
  } catch (err) {
    return handleError(err, "Failed to load the audit log.");
  }
}
