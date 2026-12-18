import { NextResponse } from "next/server";
import {
  requireLibrary, getLibrarySettings, serializeLoan, accruedFine, outstandingFine, settleFineStatus,
  dueDateAfter, dueDateFromInput, isObjectId, jsonError, badRequest,
} from "@/lib/library";
import { loanActionSchema, firstIssue } from "@/lib/librarySchemas";
import { LibraryBook } from "@/models/LibraryBook";
import { LibraryCopy } from "@/models/LibraryCopy";
import { LibraryLoan } from "@/models/LibraryLoan";

// PATCH /api/library/loans/:id  { action: "return" | "renew" | "lost" | "settleFine", ... }
//
// return / renew / lost need the "issue" capability; settling money (either
// via settleFine, or "collect"/"waive" at return/loss time) also needs
// "fines" -- someone who can only issue books leaves a fine pending for a
// person who handles money.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = loanActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));
  const body = parsed.data;

  const gate = await requireLibrary(req, body.action === "settleFine" ? "fines" : "issue");
  if ("error" in gate) return gate.error;
  const { schoolId, actor, caps } = gate;
  const { id } = await params;
  if (!isObjectId(id)) return badRequest("Loan not found.", 404);

  const fineAction = body.action === "return" || body.action === "lost" ? body.fineAction : "later";
  if (fineAction !== "later" && !caps.fines) {
    return badRequest("You can't collect or waive fines. Leave it pending for someone who can.", 403);
  }

  try {
    const loan = await LibraryLoan.findOne({ _id: id, school: schoolId });
    if (!loan) return badRequest("Loan not found.", 404);
    const settings = await getLibrarySettings(schoolId);
    const now = new Date();

    // Applies a "collect"/"waive" choice to whatever is still owed.
    const settleNow = (mode: "collect" | "waive" | "later", note?: string) => {
      const owed = outstandingFine(loan);
      if (mode === "later" || owed <= 0) return;
      if (mode === "collect") loan.finePaid = (loan.finePaid || 0) + owed;
      else loan.fineWaived = (loan.fineWaived || 0) + owed;
      loan.fineSettledAt = now;
      loan.fineSettledBy = actor;
      if (note) loan.notes = [loan.notes, note].filter(Boolean).join(" · ");
    };

    if (body.action === "settleFine") {
      if (outstandingFine(loan) <= 0) return badRequest("Nothing is owed on this loan.", 409);
      settleNow(body.mode === "paid" ? "collect" : "waive", body.note);
      loan.fineStatus = settleFineStatus(loan);
      await loan.save();
      return NextResponse.json({ success: true, data: serializeLoan(loan.toObject(), settings, now) });
    }

    if (loan.status !== "issued") return badRequest("This book has already been returned or marked lost.", 409);

    if (body.action === "renew") {
      if ((loan.renewCount || 0) >= settings.maxRenewals) {
        return badRequest(
          settings.maxRenewals === 0 ? "Renewals are turned off in Rules." : `Already renewed ${loan.renewCount} time${loan.renewCount === 1 ? "" : "s"} — the limit is ${settings.maxRenewals}.`,
          409,
        );
      }
      let dueDate = dueDateAfter(settings.loanDays, now);
      if (body.dueDate) {
        const picked = dueDateFromInput(body.dueDate);
        if (!picked) return badRequest("Pick a valid due date.");
        if (picked < dueDateAfter(0, now)) return badRequest("The new due date can't be in the past.");
        if (picked > dueDateAfter(366, now)) return badRequest("The due date can be at most a year away.");
        dueDate = picked;
      }
      // Any days already overdue are fined now, before the date moves on.
      loan.fineAmount = (loan.fineAmount || 0) + accruedFine(loan.dueDate, settings, now);
      loan.dueDate = dueDate;
      loan.renewCount = (loan.renewCount || 0) + 1;
      loan.fineStatus = settleFineStatus(loan);
      const res = await LibraryLoan.updateOne(
        { _id: loan._id, status: "issued" },
        { $set: { fineAmount: loan.fineAmount, dueDate: loan.dueDate, renewCount: loan.renewCount, fineStatus: loan.fineStatus } },
      );
      if (res.modifiedCount !== 1) return badRequest("This book was just returned at another desk.", 409);
      return NextResponse.json({ success: true, data: serializeLoan(loan.toObject(), settings, now) });
    }

    // return / lost -- both close the loan.
    loan.fineAmount = (loan.fineAmount || 0) + accruedFine(loan.dueDate, settings, now);
    loan.returnedAt = now;
    loan.returnedBy = actor;
    let copyStatus: "available" | "damaged" | "lost";
    if (body.action === "return") {
      loan.status = "returned";
      loan.returnCondition = body.condition;
      copyStatus = body.condition === "damaged" ? "damaged" : "available";
      if (body.note) loan.notes = [loan.notes, body.note].filter(Boolean).join(" · ");
    } else {
      loan.status = "lost";
      let charge = body.charge;
      if (charge === undefined) {
        const book = await LibraryBook.findById(loan.book).select("price").lean();
        charge = book?.price || 0;
      }
      loan.lostCharge = charge;
      copyStatus = "lost";
      if (body.note) loan.notes = [loan.notes, body.note].filter(Boolean).join(" · ");
    }
    settleNow(fineAction);
    loan.fineStatus = settleFineStatus(loan);

    // Close the loan only if it is still open (a second desk may have
    // returned it a moment ago), then move the copy.
    const res = await LibraryLoan.updateOne(
      { _id: loan._id, status: "issued" },
      {
        $set: {
          status: loan.status,
          returnedAt: loan.returnedAt,
          returnedBy: loan.returnedBy,
          returnCondition: loan.returnCondition,
          fineAmount: loan.fineAmount,
          lostCharge: loan.lostCharge,
          finePaid: loan.finePaid,
          fineWaived: loan.fineWaived,
          fineStatus: loan.fineStatus,
          fineSettledAt: loan.fineSettledAt,
          fineSettledBy: loan.fineSettledBy,
          notes: loan.notes,
        },
      },
    );
    if (res.modifiedCount !== 1) return badRequest("This book was just returned at another desk.", 409);
    await LibraryCopy.updateOne({ _id: loan.copy, school: schoolId }, { $set: { status: copyStatus } });

    return NextResponse.json({ success: true, data: serializeLoan(loan.toObject(), settings, now) });
  } catch (err) {
    return jsonError(err, "Failed to update the loan.");
  }
}
