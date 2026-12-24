import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { getAuthUser } from "@/lib/auth-server";
import { getLibrarySettings, serializeLoan, jsonError } from "@/lib/library";
import { Parent } from "@/models/Parent";
import { Student } from "@/models/Student";
import { LibraryLoan } from "@/models/LibraryLoan";

// GET /api/library/my -- parent view: the library books each of their
// children has out (with due dates and any fine), plus recent history.
// Read-only; scoped to the parent's own linked children.
export async function GET(req: Request) {
  const auth = getAuthUser(req);
  if (!auth || auth.role !== "parent") {
    return NextResponse.json({ success: false, message: "Unauthorized." }, { status: 401 });
  }

  try {
    await connectDB();
    const parent = await Parent.findById(auth.id).select("students").lean();
    const childIds = (parent?.students || []).map((s) => new mongoose.Types.ObjectId(String(s)));
    const [children, settings] = await Promise.all([
      Student.find({ _id: { $in: childIds }, school: auth.schoolId }).select("name class section").lean(),
      getLibrarySettings(auth.schoolId),
    ]);
    const ids = children.map((c) => c._id);
    const now = new Date();

    const [open, history] = await Promise.all([
      LibraryLoan.find({ school: auth.schoolId, borrowerType: "student", borrowerId: { $in: ids }, status: "issued" }).sort({ dueDate: 1 }).lean(),
      LibraryLoan.find({ school: auth.schoolId, borrowerType: "student", borrowerId: { $in: ids }, status: { $ne: "issued" } })
        .sort({ returnedAt: -1 })
        .limit(30)
        .lean(),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        children: children.map((c) => ({ id: String(c._id), name: c.name, class: c.class, section: c.section })),
        loanDays: settings.loanDays,
        finePerDay: settings.finePerDay,
        open: open.map((l) => serializeLoan(l, settings, now)),
        history: history.map((l) => serializeLoan(l, settings, now)),
      },
    });
  } catch (err) {
    return jsonError(err, "Failed to load library books.");
  }
}
