import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth-server";
import { SuperAdmin } from "@/models/SuperAdmin";

// Every /api/superadmin/partners/* route starts here: the existing Super
// Admin check (reused as-is) plus the admin's name for audit trails.

export interface PartnerAdmin {
  id: string;
  name: string;
}

export async function requirePartnerAdmin(req: Request): Promise<{ admin: PartnerAdmin } | { error: NextResponse }> {
  const result = await requireSuperAdmin(req);
  if ("error" in result) return result;
  const account = await SuperAdmin.findById(result.auth.id).select("name").lean();
  return { admin: { id: result.auth.id, name: account?.name || "Super Admin" } };
}
