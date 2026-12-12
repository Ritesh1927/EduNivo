import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth-server";
import { Lead, LEAD_STATUSES } from "@/models/Lead";
import { SuperAdmin } from "@/models/SuperAdmin";

type Ctx = { params: Promise<{ id: string }> };
const isId = (v: string) => /^[a-f\d]{24}$/i.test(v);
const patchSchema = z.object({ status: z.enum(LEAD_STATUSES).optional(), notes: z.string().trim().max(2000).optional() });

// PATCH /api/superadmin/leads/:id { status?, notes? } -- track follow-up
export async function PATCH(req: Request, { params }: Ctx) {
  const auth = await requireSuperAdmin(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ success: false, message: "Enquiry not found." }, { status: 404 });
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, message: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  try {
    await connectDB();
    const admin = await SuperAdmin.findById(auth.auth.id).select("name").lean();
    const set: Record<string, unknown> = {};
    if (parsed.data.notes !== undefined) set.notes = parsed.data.notes;
    if (parsed.data.status) Object.assign(set, { status: parsed.data.status, statusUpdatedAt: new Date(), handledByName: admin?.name || "Super Admin" });
    const lead = await Lead.findByIdAndUpdate(id, { $set: set }, { returnDocument: "after" }).select("-__v").lean();
    if (!lead) return NextResponse.json({ success: false, message: "Enquiry not found." }, { status: 404 });
    return NextResponse.json({ success: true, message: "Saved.", data: lead });
  } catch (err) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : "Failed to save." }, { status: 500 });
  }
}

// DELETE /api/superadmin/leads/:id -- remove spam / test entries
export async function DELETE(req: Request, { params }: Ctx) {
  const auth = await requireSuperAdmin(req);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ success: false, message: "Enquiry not found." }, { status: 404 });
  try {
    await connectDB();
    const done = await Lead.findByIdAndDelete(id);
    if (!done) return NextResponse.json({ success: false, message: "Enquiry not found." }, { status: 404 });
    return NextResponse.json({ success: true, message: "Enquiry deleted." });
  } catch (err) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : "Failed to delete." }, { status: 500 });
  }
}
