import { NextResponse } from "next/server";
import { requireLibrary, getLibrarySettings, serializeLoan, dueDateAfter, startOfToday as getStartOfToday, jsonError } from "@/lib/library";
import { LibraryBook } from "@/models/LibraryBook";
import { LibraryCopy } from "@/models/LibraryCopy";
import { LibraryLoan } from "@/models/LibraryLoan";
import { LibraryMember } from "@/models/LibraryMember";

// GET /api/library/overview -- the circulation desk's landing data, plus the
// caller's own library capabilities (the page uses these to decide which
// buttons/tabs to show; every write route re-checks them server-side).
export async function GET(req: Request) {
  const gate = await requireLibrary(req, "view");
  if ("error" in gate) return gate.error;
  const { schoolId, caps } = gate;

  try {
    const settings = await getLibrarySettings(schoolId);
    const now = new Date();
    const endOfToday = dueDateAfter(0, now);
    const soon = dueDateAfter(3, now);
    const startOfToday = getStartOfToday(now);

    const [titles, copyCounts, members, overdueLoans, dueSoonLoans, recent, pendingFines] = await Promise.all([
      LibraryBook.countDocuments({ school: schoolId }),
      LibraryCopy.aggregate<{ _id: string; n: number }>([
        { $match: { school: schoolId } },
        { $group: { _id: "$status", n: { $sum: 1 } } },
      ]),
      LibraryMember.countDocuments({ school: schoolId, isActive: true }),
      LibraryLoan.find({ school: schoolId, status: "issued", dueDate: { $lt: startOfToday } }).sort({ dueDate: 1 }).lean(),
      LibraryLoan.find({ school: schoolId, status: "issued", dueDate: { $gte: startOfToday, $lte: soon } })
        .sort({ dueDate: 1 })
        .limit(20)
        .lean(),
      LibraryLoan.find({ school: schoolId }).sort({ updatedAt: -1 }).limit(8).lean(),
      LibraryLoan.aggregate<{ total: number }>([
        { $match: { school: schoolId, fineStatus: "pending" } },
        {
          $group: {
            _id: null,
            total: { $sum: { $subtract: [{ $add: ["$fineAmount", "$lostCharge"] }, { $add: [{ $ifNull: ["$finePaid", 0] }, { $ifNull: ["$fineWaived", 0] }] }] } },
          },
        },
      ]),
    ]);

    const byStatus = Object.fromEntries(copyCounts.map((c) => [c._id, c.n])) as Record<string, number>;
    const totalCopies = copyCounts.reduce((sum, c) => sum + c.n, 0);
    const overdue = overdueLoans.map((l) => serializeLoan(l, settings, now));
    const accruing = overdue.reduce((sum, l) => sum + l.accruingFine, 0);

    return NextResponse.json({
      success: true,
      data: {
        caps,
        settings,
        stats: {
          titles,
          copies: totalCopies,
          available: byStatus.available || 0,
          issued: byStatus.issued || 0,
          lostOrDamaged: (byStatus.lost || 0) + (byStatus.damaged || 0),
          overdue: overdue.length,
          dueToday: dueSoonLoans.filter((l) => l.dueDate <= endOfToday).length,
          members,
          finesPending: (pendingFines[0]?.total || 0) + accruing,
        },
        overdue: overdue.slice(0, 20),
        dueSoon: dueSoonLoans.map((l) => serializeLoan(l, settings, now)),
        recent: recent.map((l) => serializeLoan(l, settings, now)),
      },
    });
  } catch (err) {
    return jsonError(err, "Failed to load the library overview.");
  }
}
