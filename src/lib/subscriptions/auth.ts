import { NextResponse } from "next/server";
import { getAuthUser, requireSuperAdmin } from "@/lib/auth-server";
import { SuperAdmin } from "@/models/SuperAdmin";
import { Admin } from "@/models/Admin";
import { connectDB } from "@/lib/db";
import { clientIp } from "./http";

// Who may do what (per the spec): only a Super Admin manages packages,
// pricing, features, orders, revenue and licenses; a School Admin views
// their own package, invoices, licenses and transactions and buys add-ons.
// Both reuse the existing auth checks unchanged.

export interface Actor {
  id: string;
  name: string;
  role: "superadmin" | "schooladmin";
  ip: string;
}

export async function requireSubAdmin(req: Request): Promise<{ actor: Actor } | { error: NextResponse }> {
  const result = await requireSuperAdmin(req);
  if ("error" in result) return result;
  const account = await SuperAdmin.findById(result.auth.id).select("name").lean();
  return { actor: { id: result.auth.id, name: account?.name || "Super Admin", role: "superadmin", ip: clientIp(req) } };
}

export interface SchoolActor extends Actor {
  schoolId: string;
  schoolName: string;
  email: string;
}

export async function requireSchoolAdmin(req: Request): Promise<{ actor: SchoolActor } | { error: NextResponse }> {
  const auth = getAuthUser(req);
  if (!auth || auth.role !== "schooladmin") {
    return { error: NextResponse.json({ success: false, message: "Only the school admin can manage the subscription." }, { status: 401 }) };
  }
  await connectDB();
  const admin = await Admin.findById(auth.schoolId).select("name email schoolName isActive").lean();
  if (!admin || admin.isActive === false) {
    return { error: NextResponse.json({ success: false, message: "School account not found." }, { status: 401 }) };
  }
  return {
    actor: { id: auth.id, name: admin.name || "School Admin", role: "schooladmin", ip: clientIp(req), schoolId: String(auth.schoolId), schoolName: admin.schoolName || "", email: admin.email || "" },
  };
}
