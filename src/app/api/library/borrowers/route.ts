import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { escapeRegex } from "@/lib/helpers";
import { requireLibrary, getLibrarySettings, maxBooksFor, studentDetail, staffDetail, startOfToday, outstandingFine, jsonError, badRequest } from "@/lib/library";
import { Student } from "@/models/Student";
import { Teacher } from "@/models/Teacher";
import { LibraryMember } from "@/models/LibraryMember";
import { LibraryLoan, type BorrowerType } from "@/models/LibraryLoan";

// GET /api/library/borrowers?type=student|staff|member&q= -- people the desk
// can lend to, with how many books each already has out (and the limit), so
// the issue dialog can warn before a request is even made.
export async function GET(req: Request) {
  const gate = await requireLibrary(req, "view");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;

  try {
    const url = new URL(req.url);
    const type = url.searchParams.get("type") as BorrowerType | null;
    if (type !== "student" && type !== "staff" && type !== "member") return badRequest("Unknown borrower type.");
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const rx = q ? new RegExp(escapeRegex(q), "i") : null;
    const LIMIT = 20;

    let people: { id: mongoose.Types.ObjectId; name: string; code: string; detail: string }[] = [];
    if (type === "student") {
      const filter: Record<string, unknown> = { school: schoolId, isActive: { $ne: false }, isGraduated: { $ne: true } };
      if (rx) filter.$or = [{ name: rx }, { studentId: rx }, { admissionNo: rx }, { rollNumber: rx }];
      const rows = await Student.find(filter).select("name studentId class section rollNumber").sort({ name: 1 }).limit(LIMIT).lean();
      people = rows.map((s) => ({ id: s._id as mongoose.Types.ObjectId, name: s.name, code: s.studentId || "", detail: studentDetail(s) }));
    } else if (type === "staff") {
      const filter: Record<string, unknown> = { school: schoolId, isActive: { $ne: false } };
      if (rx) filter.$or = [{ name: rx }, { teacherId: rx }, { email: rx }, { phone: rx }];
      const rows = await Teacher.find(filter).select("name teacherId designation department staffType").sort({ name: 1 }).limit(LIMIT).lean();
      people = rows.map((t) => ({ id: t._id as mongoose.Types.ObjectId, name: t.name, code: t.teacherId || "", detail: staffDetail(t) }));
    } else {
      const filter: Record<string, unknown> = { school: schoolId, isActive: true };
      if (rx) filter.$or = [{ name: rx }, { phone: rx }, { memberCode: rx }, { email: rx }];
      const rows = await LibraryMember.find(filter).select("name memberCode phone").sort({ name: 1 }).limit(LIMIT).lean();
      people = rows.map((m) => ({ id: m._id as mongoose.Types.ObjectId, name: m.name, code: m.memberCode, detail: m.phone }));
    }

    const settings = await getLibrarySettings(schoolId);
    const loans = await LibraryLoan.find({
      school: schoolId,
      borrowerType: type,
      borrowerId: { $in: people.map((p) => p.id) },
      $or: [{ status: "issued" }, { fineStatus: "pending" }],
    })
      .select("borrowerId status dueDate fineStatus fineAmount lostCharge finePaid fineWaived")
      .lean();
    const todayStart = startOfToday();
    const limit = maxBooksFor(settings, type);

    return NextResponse.json({
      success: true,
      data: people.map((p) => {
        const mine = loans.filter((l) => String(l.borrowerId) === String(p.id));
        const open = mine.filter((l) => l.status === "issued");
        return {
          id: String(p.id),
          type,
          name: p.name,
          code: p.code,
          detail: p.detail,
          activeLoans: open.length,
          overdueLoans: open.filter((l) => l.dueDate < todayStart).length,
          pendingFine: mine.reduce((sum, l) => sum + outstandingFine(l), 0),
          limit,
        };
      }),
    });
  } catch (err) {
    return jsonError(err, "Failed to search borrowers.");
  }
}
