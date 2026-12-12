import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth-server";
import { Lead } from "@/models/Lead";

// GET /api/superadmin/leads/stats -- new (not yet followed up) demo requests and
// contact messages, for the sidebar badge. Polled, so it stays tiny.
export async function GET(req: Request) {
  const auth = await requireSuperAdmin(req);
  if ("error" in auth) return auth.error;
  try {
    await connectDB();
    const fresh = await Lead.countDocuments({ kind: { $in: ["demo", "contact"] }, $or: [{ status: "new" }, { status: { $exists: false } }] });
    return NextResponse.json({ success: true, data: { new: fresh } });
  } catch (err) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : "Failed." }, { status: 500 });
  }
}
