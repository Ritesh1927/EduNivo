import { NextResponse } from "next/server";
import { escapeRegex } from "@/lib/helpers";
import {
  requireLibrary, getLibrarySettings, serializeLoan, resolveBorrower, maxBooksFor, dueDateAfter, dueDateFromInput,
  startOfToday, normalizeAccessionNo, isObjectId, jsonError, badRequest,
} from "@/lib/library";
import { issueSchema, firstIssue } from "@/lib/librarySchemas";
import { LibraryBook } from "@/models/LibraryBook";
import { LibraryCopy } from "@/models/LibraryCopy";
import { LibraryLoan, BORROWER_TYPES, type BorrowerType } from "@/models/LibraryLoan";

// GET /api/library/loans?status=active|overdue|fines|returned|lost|all
//   &q=&borrowerType=&borrowerId=&accessionNo=&page=&limit=
export async function GET(req: Request) {
  const gate = await requireLibrary(req, "view");
  if ("error" in gate) return gate.error;
  const { schoolId } = gate;

  try {
    const url = new URL(req.url);
    const status = url.searchParams.get("status") || "active";
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const borrowerType = url.searchParams.get("borrowerType") || "";
    const borrowerId = url.searchParams.get("borrowerId") || "";
    const accessionNo = (url.searchParams.get("accessionNo") || "").trim();
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 20));

    const settings = await getLibrarySettings(schoolId);
    const now = new Date();
    const todayStart = startOfToday(now);

    const and: Record<string, unknown>[] = [{ school: schoolId }];
    if (status === "active") and.push({ status: "issued" });
    else if (status === "overdue") and.push({ status: "issued", dueDate: { $lt: todayStart } });
    else if (status === "returned") and.push({ status: "returned" });
    else if (status === "lost") and.push({ status: "lost" });
    else if (status === "fines") {
      // Recorded and unsettled, or still building up on an overdue book.
      and.push({ $or: [{ fineStatus: "pending" }, ...(settings.finePerDay > 0 ? [{ status: "issued", dueDate: { $lt: todayStart } }] : [])] });
    }
    if ((BORROWER_TYPES as readonly string[]).includes(borrowerType)) and.push({ borrowerType });
    if (isObjectId(borrowerId)) and.push({ borrowerId });
    if (accessionNo) and.push({ accessionNo: normalizeAccessionNo(accessionNo) });
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      and.push({ $or: [{ bookTitle: rx }, { borrowerName: rx }, { borrowerCode: rx }, { accessionNo: normalizeAccessionNo(q) }] });
    }
    const filter = { $and: and };
    const sort: Record<string, 1 | -1> = status === "active" || status === "overdue" ? { dueDate: 1 } : { updatedAt: -1 };

    const [total, loans] = await Promise.all([
      LibraryLoan.countDocuments(filter),
      LibraryLoan.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    ]);

    return NextResponse.json({
      success: true,
      data: { loans: loans.map((l) => serializeLoan(l, settings, now)), total, page, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return jsonError(err, "Failed to load loans.");
  }
}

// POST /api/library/loans -- issue one copy to one borrower.
export async function POST(req: Request) {
  const gate = await requireLibrary(req, "issue");
  if ("error" in gate) return gate.error;
  const { schoolId, actor } = gate;

  const parsed = issueSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(firstIssue(parsed.error));
  const { copyId, borrowerType, borrowerId, notes } = parsed.data;
  if (!isObjectId(copyId)) return badRequest("Book copy not found.", 404);

  try {
    const borrower = await resolveBorrower(String(schoolId), borrowerType as BorrowerType, borrowerId);
    if (!borrower) return badRequest("Borrower not found.", 404);
    if (!borrower.active) return badRequest(`${borrower.name} is inactive and can't borrow books.`, 409);

    const settings = await getLibrarySettings(schoolId);
    const now = new Date();
    const open = await LibraryLoan.countDocuments({ school: schoolId, borrowerType, borrowerId, status: "issued" });
    const max = maxBooksFor(settings, borrowerType as BorrowerType);
    if (open >= max) {
      return badRequest(`${borrower.name} already has ${open} book${open === 1 ? "" : "s"} out — the limit is ${max}. Return one first, or raise the limit in Rules.`, 409);
    }

    let dueDate = dueDateAfter(settings.loanDays, now);
    if (parsed.data.dueDate) {
      const picked = dueDateFromInput(parsed.data.dueDate);
      if (!picked) return badRequest("Pick a valid due date.");
      if (picked < dueDateAfter(0, now)) return badRequest("The due date can't be in the past.");
      if (picked > dueDateAfter(366, now)) return badRequest("The due date can be at most a year away.");
      dueDate = picked;
    }

    // Atomic available -> issued flip: two desks issuing the same copy at
    // the same moment can never both succeed.
    const copy = await LibraryCopy.findOneAndUpdate(
      { _id: copyId, school: schoolId, status: "available" },
      { $set: { status: "issued" } },
      { returnDocument: "after" },
    );
    if (!copy) {
      const existing = await LibraryCopy.findOne({ _id: copyId, school: schoolId }).select("status accessionNo").lean();
      if (!existing) return badRequest("Book copy not found.", 404);
      return badRequest(`Copy ${existing.accessionNo} is ${existing.status === "issued" ? "already issued to someone" : `marked ${existing.status}`}.`, 409);
    }

    try {
      const book = await LibraryBook.findById(copy.book).select("title").lean();
      const loan = await LibraryLoan.create({
        school: schoolId,
        copy: copy._id,
        book: copy.book,
        bookTitle: book?.title || "",
        accessionNo: copy.accessionNo,
        borrowerType,
        borrowerId: borrower.id,
        borrowerName: borrower.name,
        borrowerCode: borrower.code,
        borrowerDetail: borrower.detail,
        issuedAt: now,
        dueDate,
        issuedBy: actor,
        notes,
      });
      return NextResponse.json({ success: true, data: serializeLoan(loan.toObject(), settings, now) }, { status: 201 });
    } catch (err) {
      await LibraryCopy.updateOne({ _id: copy._id, status: "issued" }, { $set: { status: "available" } });
      throw err;
    }
  } catch (err) {
    return jsonError(err, "Failed to issue the book.");
  }
}
